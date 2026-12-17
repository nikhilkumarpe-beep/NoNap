import base64
import json
import unittest
from io import BytesIO

from PIL import Image

from frame_input import MAX_BYTES, MAX_TEXT, read_frame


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
