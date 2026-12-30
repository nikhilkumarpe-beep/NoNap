import asyncio
import base64
from unittest.mock import AsyncMock
import json
import unittest
from io import BytesIO

from PIL import Image

from frame_input import MAX_BYTES, MAX_TEXT, read_frame, receive_frame


def picture(fmt="JPEG", size=(16, 16)):
    buf = BytesIO()
    Image.new("RGB", size).save(buf, fmt)
    return buf.getvalue()


class FrameTests(unittest.TestCase):
    def test_binary_and_expo(self):
        raw = picture()
        text = json.dumps({"frame": base64.b64encode(raw).decode()})
        self.assertEqual(read_frame({"bytes": raw}), raw)
        self.assertEqual(read_frame({"text": text}), raw)

    def test_invalid_inputs(self):
        for text in ["", "{}", "null", "[]", '{"frame":"!"}', "x" * (MAX_TEXT + 1)]:
            with self.assertRaises(ValueError):
                read_frame({"text": text})
        for raw in [b"", b"bad", picture("PNG"), picture()[:20], b"x" * (MAX_BYTES + 1)]:
            with self.assertRaises(ValueError):
                read_frame({"bytes": raw})

    def test_resolution(self):
        with self.assertRaisesRegex(ValueError, "resolution"):
            read_frame({"bytes": picture(size=(2560, 1441))})

    def test_missing_trailer_after_valid_header(self):
        partial = picture()[:-2]
        for frame in ({"bytes": partial}, {"text": json.dumps({"frame": base64.b64encode(partial).decode()})}):
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                read_frame(frame)


class CameraSessionTests(unittest.IsolatedAsyncioTestCase):
    async def test_idle_camera_releases_connection(self):
        socket = AsyncMock()
        socket.receive.side_effect = asyncio.Event().wait
        result = await receive_frame(socket, timeout=0.01)
        socket.close.assert_awaited_once_with(code=1001, reason="Camera idle")
        self.assertEqual(result["type"], "websocket.disconnect")

    async def test_active_camera_stays_connected(self):
        socket = AsyncMock()
        socket.receive.return_value = {"bytes": picture()}
        self.assertEqual(await receive_frame(socket), socket.receive.return_value)
        socket.close.assert_not_awaited()
