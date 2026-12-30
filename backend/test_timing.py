import unittest
from pipeline.hysteresis import HysteresisBuffer


class TimingTests(unittest.TestCase):
    def test_consistent_across_capture_rates(self):
        for rate in (2, 5, 15, 30):
            stream = HysteresisBuffer()
            states = [stream.update(0.1, 0, i / rate) for i in range(3 * rate + 1)]
            self.assertEqual(states.index("DROWSY"), 3 * rate)
            self.assertEqual(states.index("CAUTION"), rate)

    def test_blink_and_yawn_count_once(self):
        stream = HysteresisBuffer()
        stream.update(0.1, 0, 0)
        self.assertEqual(stream.update(0.4, 0, 0.2), "ALERT")
        for t in (1, 1.5, 2, 2.5):
            stream.update(0.4, 0.7, t)
        self.assertEqual((stream.yawn_count, stream.blink_count, stream.state), (1, 1, "CAUTION"))

    def test_data_loss_cannot_clear_alarm(self):
        stream = HysteresisBuffer()
        for t in range(4):
            stream.update(0.2, 0, t)
        self.assertEqual(stream.interrupt(), "UNKNOWN")
        self.assertEqual(stream.update(0.4, 0, 10), "DROWSY")
        self.assertEqual(stream.update(0.4, 0, 11), "DROWSY")
        self.assertEqual(stream.update(0.4, 0, 12), "ALERT")

    def test_gap_or_invalid_sample_breaks_evidence(self):
        stream = HysteresisBuffer()
        for t in (0, 1, 2):
            stream.update(0.2, 0, t)
        self.assertEqual(stream.update(0.2, 0, 4), "ALERT")
        self.assertEqual(stream.update(float("nan"), 0, 5), "UNKNOWN")
        self.assertEqual(stream.update(0.2, 0, 6), "ALERT")
