import unittest

from pipeline.ear_mar import calculate


class LandmarkTests(unittest.TestCase):
    def setUp(self):
        self.points = [(0, 0)] * 68
        eye = [(0, 0), (1, 1), (3, 1), (4, 0), (3, -1), (1, -1)]
        self.points[36:42] = eye
        self.points[42:48] = eye
        self.points[54] = (10, 0)
        self.points[66] = (0, 3)

    def test_ratios_and_closed_eyes(self):
        self.assertEqual(calculate(self.points), (0.5, 0.3))
        self.points[36:48] = [(x, 0) for x, _ in self.points[36:48]]
        self.assertEqual(calculate(self.points), (0.0, 0.3))

    def test_missing_and_collapsed_geometry(self):
        with self.assertRaises(ValueError):
            calculate(self.points[:-1])
        for index in (39, 45, 54):
            points = self.points.copy()
            points[index] = (0, 0)
            with self.assertRaises(ValueError):
                calculate(points)

    def test_invalid_coordinates(self):
        self.points[62] = (float("nan"), 0)
        with self.assertRaises(ValueError):
            calculate(self.points)

    def test_invalid_unused_overlay_points(self):
        for point in ((float("inf"), 0), (0, float("nan")), (1,), (1, 2, 3),
                      ("not-a-number", 0), None):
            with self.subTest(point=point):
                points = self.points.copy()
                points[0] = point
                with self.assertRaises(ValueError):
                    calculate(points)
