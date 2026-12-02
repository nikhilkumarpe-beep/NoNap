import base64
import unittest

import cv2
import numpy as np
from fastapi.testclient import TestClient

from main import MAX_FRAME_BYTES, MAX_JSON_FRAME_CHARS, app


class DetectionWebSocketTest(unittest.TestCase):
    def test_recovers_from_invalid_frames_and_accepts_both_encodings(self):
        with TestClient(app) as client:
            health = client.get('/health').json()
            self.assertTrue(health['detector_ready'], health.get('detector_error'))
            ok, jpeg = cv2.imencode('.jpg', np.zeros((160, 160, 3), dtype=np.uint8))
            self.assertTrue(ok)
            frame = jpeg.tobytes()
            with client.websocket_connect('/detection') as socket:
                socket.send_bytes(b'x' * (MAX_FRAME_BYTES + 1))
                self.assertEqual(socket.receive_json()['error'], 'Image frame is too large')
                socket.send_json({'frame': 'x' * MAX_JSON_FRAME_CHARS})
                self.assertEqual(socket.receive_json()['error'], 'Image frame is too large')
                socket.send_json({'frame': ''})
                self.assertEqual(socket.receive_json()['error'], 'Invalid image frame')
                socket.send_bytes(b'not an image')
                self.assertEqual(socket.receive_json()['error'], 'Invalid image frame')
                for send in (
                    lambda: socket.send_bytes(frame),
                    lambda: socket.send_json({'frame': base64.b64encode(frame).decode('ascii')}),
                ):
                    send()
                    result = socket.receive_json()
                    self.assertEqual(result['state'], 'UNKNOWN')
                    self.assertEqual(result['bbox'], [])
                    self.assertNotIn('error', result)
