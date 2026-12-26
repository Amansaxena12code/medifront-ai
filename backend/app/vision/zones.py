"""Experimental single-camera observations. No identity or medical inference."""
import os
import time
from collections import deque

history = deque(maxlen=5)


review_until = 0.0


def reset():
    global review_until
    history.clear()
    review_until = 0.0


def observe(detections, width):
    global review_until
    counts = dict.fromkeys("ABC", 0)
    shapes = []
    for detection in detections:
        x, y, right, bottom = detection["box_xyxy"]
        center = (x + right) / (2 * width)
        counts["ABC"[max(0, min(2, int(3 * center)))]] += 1
        shapes.append((center, (right-x)/max(1, bottom-y)))
    history.append((time.monotonic(), counts, shapes))

    rows = list(history)
    if len(rows) == 5 and rows[-1][0]-rows[0][0] < 5 and transition(rows):
        review_until = time.monotonic() + 12


def transition(rows):
    return any(ratio < 0.8 and all(
        any(abs(cx-x) < 0.18 and r > 1.25 for cx, r in row[2]) for row in rows[-3:])
        for x, ratio in rows[0][2])


def snapshot():
    rows = list(history)
    if len(rows) < 5 or time.monotonic()-rows[0][0] > 5:
        return {"counts": {}, "review": False, "routing": False}
    counts = {k: sorted(row[1][k] for row in rows)[2] for k in "ABC"}
    # Upright box followed by three wide boxes in the same horizontal region.
    review = time.monotonic() < review_until
    return {"counts": counts, "review": review,
            "routing": os.getenv("CAMERA_COUNTERS") == "ABC"}


def adjust(loads):
    state = snapshot()
    if not state["routing"]:
        return loads
    return {k: max(loads.get(k, 0), n) for k, n in state["counts"].items()}
