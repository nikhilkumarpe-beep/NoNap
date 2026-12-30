"""Measure dlib landmarks, distinguishing closed eyes from missing geometry."""
from math import dist, isfinite


def ratio(opening: float, width: float) -> float:
    if width <= 0 or not isfinite(width) or not isfinite(opening):
        raise ValueError("Invalid landmark geometry")
    return opening / width


def compute_ear(eye_landmarks) -> float:
    a, b, c, d, e, f = eye_landmarks
    return ratio((dist(b, f) + dist(c, e)) / 2, dist(a, d))


def compute_mar(mouth_landmarks) -> float:
    # Inner lip gap (62, 66) divided by mouth width (48, 54).
    return ratio(dist(mouth_landmarks[14], mouth_landmarks[18]),
                 dist(mouth_landmarks[0], mouth_landmarks[6]))


def calculate(landmarks) -> tuple[float, float]:
    if len(landmarks) != 68:
        raise ValueError("Expected 68 facial landmarks")
    left = compute_ear(landmarks[36:42])
    right = compute_ear(landmarks[42:48])
    return round((left + right) / 2, 4), round(compute_mar(landmarks[48:68]), 4)
