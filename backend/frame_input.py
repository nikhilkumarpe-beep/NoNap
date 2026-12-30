"""Bound frame parsing before handing image data to OpenCV."""
import asyncio
import base64
import json
from io import BytesIO

from PIL import Image

MAX_BYTES = 2 * 1024 * 1024
MAX_TEXT = 4 * ((MAX_BYTES + 2) // 3) + 1024
MAX_PIXELS = 2560 * 1440


async def receive_frame(socket, timeout=30):
    """Release idle camera sessions without timing out inference itself."""
    try:
        return await asyncio.wait_for(socket.receive(), timeout=timeout)
    except asyncio.TimeoutError:
        await socket.close(code=1001, reason="Camera idle")
        return {"type": "websocket.disconnect"}


def read_frame(message):
    raw = message.get("bytes")
    if raw is None:
        text = message.get("text")
        if not isinstance(text, str) or len(text) > MAX_TEXT:
            raise ValueError("Missing or oversized frame message")
        try:
            raw = base64.b64decode(json.loads(text)["frame"], validate=True)
        except (KeyError, TypeError, ValueError, RecursionError) as exc:
            raise ValueError("Expected JSON with a base64 frame") from exc
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError("Expected a nonempty JPEG up to 2 MiB")
    try:
        with Image.open(BytesIO(raw), formats=["JPEG"]) as image:
            if image.width * image.height > MAX_PIXELS:
                raise ValueError("Reduce camera resolution to 2560 × 1440 or lower")
    except (OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise ValueError("Invalid JPEG header") from exc
    # OpenCV may still return a partial image for a missing JPEG trailer.
    if not raw.endswith(b"\xff\xd9"):
        raise ValueError("Incomplete JPEG frame")
    return raw
