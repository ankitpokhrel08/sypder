"""Draw the live view: tracked faces with boxes, matching the UI's colour language."""

from __future__ import annotations

import cv2
import numpy as np

from spyderweb.watch.runner import FaceDecision

# BGR versions of the UI tokens.
CANDIDATE = (36, 165, 245)  # amber
TRACKED = (224, 208, 208)  # silver
LOW_QUALITY = (152, 138, 138)  # muted
VOID = (7, 3, 2)
JPEG_QUALITY = 70
MAX_WIDTH = 960


def annotate(image: np.ndarray, decisions: list[FaceDecision]) -> np.ndarray:
    out = image.copy()
    for d in decisions:
        x1, y1, x2, y2 = d.face.bbox
        if d.candidate:
            colour, label = CANDIDATE, f"#{d.track_id} CANDIDATE"
        elif d.low_quality:
            colour, label = LOW_QUALITY, f"#{d.track_id} LOW QUALITY"
        else:
            colour, label = TRACKED, f"#{d.track_id}"
        cv2.rectangle(out, (x1, y1), (x2, y2), colour, 2 if d.candidate else 1)
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        top = min(out.shape[0] - th - 6, y2 + 2)
        cv2.rectangle(
            out, (x1, top), (x1 + tw + 6, top + th + 6), colour if d.candidate else VOID, -1
        )
        text_colour = VOID if d.candidate else colour
        cv2.putText(
            out, label, (x1 + 3, top + th + 2), cv2.FONT_HERSHEY_SIMPLEX, 0.45, text_colour, 1
        )
    return out


def to_jpeg(image: np.ndarray, max_width: int = MAX_WIDTH) -> bytes:
    h, w = image.shape[:2]
    if w > max_width:
        image = cv2.resize(image, (max_width, int(h * max_width / w)))
    ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
    return encoded.tobytes() if ok else b""
