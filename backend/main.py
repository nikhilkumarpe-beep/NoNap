"""WebSocket inference service for the NoNap driver-drowsiness prototype.

Run from the backend directory with: python -m uvicorn main:app --host 0.0.0.0 --port 8765
"""
import logging
from threading import Lock
import time

import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from frame_input import MAX_BYTES, MAX_PIXELS, read_frame, receive_frame
from pipeline.alert_engine import generate_alert_payload
from pipeline.clahe import enhance
from starlette.concurrency import run_in_threadpool
from pipeline.ear_mar import calculate
from pipeline.hysteresis import HysteresisBuffer
from pipeline.vit_analyzer import ViTAnalyzer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nonap")

app = FastAPI(title="NoNap Inference API", version="1.0.0")
detector = None
detector_error = None


@app.on_event("startup")
def load_models():
    global detector, detector_error
    try:
        from pipeline.detector import FaceDetector
        detector = FaceDetector()
        detector_error = None
    except Exception as exc:
        detector_error = str(exc)
        logger.exception("Unable to initialize face detector")


@app.get("/health")
def health():
    return {
        "status": "ok" if detector is not None else "degraded",
        "detector_ready": detector is not None,
        "detector_error": "Model initialization failed" if detector_error else None,
        "frame_limits": {"bytes": MAX_BYTES, "pixels": MAX_PIXELS},
        "fatigue_model": "EAR/MAR fallback (ViT weights not configured)",
    }


@app.get("/ready")
def ready():
    from fastapi.responses import JSONResponse

    return JSONResponse(health(), status_code=200 if detector is not None else 503)


# The shared model is not reentrant. Do not queue a backlog of stale frames.
model_lock = Lock()


def inspect_frame(message):
    raw = read_frame(message)
    if detector is None:
        return None, "Detector unavailable"
    if not model_lock.acquire(blocking=False):
        return None, "Detector busy"
    try:
        frame = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
        if frame is None:
            return None, "Invalid image frame"
        enhanced, lighting = enhance(frame)
        faces = detector.detect(enhanced)
        if not faces:
            return None, "No face detected"
        if len(faces) != 1:
            return None, "Multiple faces detected"
        face = faces[0]
        ear, mar = calculate(face.landmarks_68)
        return (face, lighting, ear, mar), None
    finally:
        model_lock.release()


@app.websocket("/detection")
async def detection_socket(websocket: WebSocket):
    await websocket.accept()
    state_machine = HysteresisBuffer()
    analyzer = ViTAnalyzer()
    previous_frame_time = None

    try:
        while True:
            message = await receive_frame(websocket)
            if message.get("type") == "websocket.disconnect":
                break
            try:
                result, error = await run_in_threadpool(inspect_frame, message)
            except (ValueError, cv2.error):
                result, error = None, "Invalid frame or landmarks"
            if result is None:
                previous_frame_time = None
                await websocket.send_json({
                    "state": state_machine.interrupt(), "error": error,
                    "ear": 0.0, "mar": 0.0, "bbox": [], "landmarks": [],
                    "alarm_latched": state_machine.latched,
                })
                continue
            face, lighting, ear, mar = result
            now = time.monotonic()
            elapsed = now - previous_frame_time if previous_frame_time is not None else 0
            fps = 1 / elapsed if elapsed > 0 else 0
            previous_frame_time = now
            state = state_machine.update(ear, mar, now)
            fatigue_prob = analyzer.analyze(face.eye_roi, face.mouth_roi, ear, mar)
            fatigue_prob = analyzer.get_final_score(fatigue_prob, ear, mar)

            payload = generate_alert_payload(
                state=state,
                ear=ear,
                mar=mar,
                fatigue_prob=fatigue_prob,
                blink_count=state_machine.blink_count,
                yawn_count=state_machine.yawn_count,
                lighting=lighting,
                fps=fps,
                bbox=face.bounding_box,
                landmarks=face.landmarks_68,
            )
            payload["alarm_latched"] = state_machine.latched
            payload["score_source"] = "ear_mar_heuristic"
            await websocket.send_json(payload)
    except WebSocketDisconnect:
        logger.info("Detection client disconnected")
    except Exception:
        logger.exception("Detection WebSocket failed")
        try:
            await websocket.close(code=1011, reason="Inference error")
        except Exception:
            pass
