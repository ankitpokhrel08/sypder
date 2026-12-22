"""README detection example on a ChokePoint CCTV frame (P1E_S1_C1, frame 272).

uv run python documentation/figures/detection_demo.py
SCRFD boxes and 5 landmarks on the frame, then each aligned 112×112 crop with its
interocular distance (IOD) and quality score Q, exactly as SPYDER computes them.
"""

from __future__ import annotations

from pathlib import Path

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from spyderweb.config import load_settings  # noqa: E402
from spyderweb.perception.engine import FaceDetector  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
FRAME = ROOT / "data/benchmarks/chokepoint/P1E_S1_C1/00000272.jpg"
OUT = ROOT / "documentation/assets/detection-demo.jpg"
POINTS = ["#3fa9f5", "#3fa9f5", "#3a9a5b", "#f5a623", "#f5a623"]  # eyes, nose, mouth


def main() -> None:
    image = cv2.imread(str(FRAME))
    faces = sorted(FaceDetector(load_settings()).detect(image), key=lambda f: -f.area)
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    fig = plt.figure(figsize=(12, 5.2), dpi=180)
    grid = fig.add_gridspec(1, 1 + len(faces), width_ratios=[3.2] + [1] * len(faces), wspace=0.08)
    ax = fig.add_subplot(grid[0, 0])
    ax.imshow(rgb)
    ax.set_title("ChokePoint CCTV frame (800×600): SCRFD-10G boxes and 5 landmarks", fontsize=11)
    for n, face in enumerate(faces, 1):
        x1, y1, x2, y2 = face.bbox
        colour = "#2fbf55" if face.quality >= 0.3 else "#e5483a"
        ax.add_patch(plt.Rectangle((x1, y1), x2 - x1, y2 - y1, fill=False, lw=1.6, ec=colour))
        ax.text(x1, y1 - 4, f"#{n} det {face.det_score:.2f}", color=colour, fontsize=8.5,
                weight="bold", va="bottom")  # fmt: skip
        for (px, py), c in zip(face.landmarks, POINTS, strict=True):
            ax.plot(px, py, "o", ms=2.6, color=c)
    ax.axis("off")
    for n, face in enumerate(faces, 1):
        crop_ax = fig.add_subplot(grid[0, n])
        crop_ax.imshow(cv2.cvtColor(face.crop, cv2.COLOR_BGR2RGB))
        crop_ax.set_title(f"#{n} aligned 112×112", fontsize=10)
        crop_ax.axis("off")
        verdict = "near and sharp" if face.quality >= 0.3 else "far and blurred"
        label = f"IOD {face.interocular_px:.0f} px · Q {face.quality:.2f}\n{verdict}"
        crop_ax.text(0.5, -0.04, label, transform=crop_ax.transAxes, ha="center", va="top",
                     fontsize=9.5)  # fmt: skip
    fig.savefig(OUT, bbox_inches="tight", pil_kwargs={"quality": 90})
    print(OUT, [(round(f.interocular_px), round(f.quality, 2)) for f in faces])


if __name__ == "__main__":
    main()
