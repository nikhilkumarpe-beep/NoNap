"""Exercise the real WebSocket, JPEG and OpenCV path using synthetic detections."""
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient

import main
from test_frame_input import picture


def face():
    landmarks = [(0, 0)] * 68
    for i in (39, 45, 54):
        landmarks[i] = (8, 0)
    return SimpleNamespace(landmarks_68=landmarks, eye_roi=None, mouth_roi=None,
                           bounding_box=[1, 1, 8, 8])


class StreamTests(TestCase):
    def test_readiness_and_model_loss(self):
        client = TestClient(main.app)
        with patch.object(main, "detector", None):
            self.assertEqual(client.get("/ready").status_code, 503)
            with client.websocket_connect("/detection") as ws:
                ws.send_bytes(picture())
                self.assertEqual(ws.receive_json()["state"], "UNKNOWN")

    def test_bad_frames_and_ambiguous_faces_do_not_end_session(self):
        model = Mock()
        model.detect.side_effect = [[], [face(), face()], [face()]]
        with patch.object(main, "detector", model):
            client = TestClient(main.app)
            self.assertEqual(client.get("/ready").status_code, 200)
            with client.websocket_connect("/detection") as ws:
                for raw in [b"bad", picture(), picture()]:
                    ws.send_bytes(raw)
                    result = ws.receive_json()
                    self.assertEqual(result["state"], "UNKNOWN")
                    self.assertEqual(result["landmarks"], [])
                ws.send_bytes(picture())
                self.assertEqual(ws.receive_json()["score_source"], "ear_mar_heuristic")

    def test_busy_model_drops_frame_without_queueing(self):
        with patch.object(main, "detector", Mock()) as detector, main.model_lock:
            with TestClient(main.app).websocket_connect("/detection") as ws:
                ws.send_bytes(picture())
                self.assertEqual(ws.receive_json()["error"], "Detector busy")
                detector.detect.assert_not_called()
