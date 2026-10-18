"""Face detection, alignment, quality scoring and embedding in one place.

Wraps the InsightFace ONNX models (SCRFD detector + ArcFace recognizer). The
quality gate runs before embedding, so rejected faces are never embedded.
"""

from __future__ import annotations

import logging
import warnings
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from insightface.app import FaceAnalysis
from insightface.utils import face_align

from spyderweb.config import Settings
from spyderweb.models import require_pack
from spyderweb.perception.quality import interocular_distance, quality_score, sharpness
from spyderweb.types import BBox

# scikit-image deprecation noise from inside insightface's alignment code.
warnings.filterwarnings("ignore", category=FutureWarning, module="insightface")

EMBEDDING_DIM = 512

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DetectedFace:
    bbox: BBox
    landmarks: np.ndarray  # (5, 2): eyes, nose, mouth corners
    det_score: float
    interocular_px: float
    quality: float
    embedding: np.ndarray | None  # (512,) unit norm; None if below the quality gate

    @property
    def area(self) -> int:
        x1, y1, x2, y2 = self.bbox
        return max(0, x2 - x1) * max(0, y2 - y1)


def onnx_providers(device: str) -> list[str]:
    """Pick ONNX Runtime execution providers for a config device value."""
    available = set(ort.get_available_providers())
    preferred = {
        "auto": ["CoreMLExecutionProvider", "CUDAExecutionProvider"],
        "mps": ["CoreMLExecutionProvider"],
        "cuda": ["CUDAExecutionProvider"],
        "cpu": [],
    }[device]
    return [p for p in preferred if p in available] + ["CPUExecutionProvider"]


class FaceEngine:
    def __init__(self, settings: Settings):
        rec = settings.recognition
        model_dir = require_pack(settings.paths.resolve(settings.paths.models_dir), rec.model)
        self.quality_gate = rec.quality_gate
        self.providers = onnx_providers(settings.device)

        try:
            app = self._load(model_dir, self.providers)
        except Exception as error:  # e.g. CoreML cannot compile (full disk, OS issue)
            if self.providers == ["CPUExecutionProvider"]:
                raise
            logger.warning("%s failed (%s); falling back to CPU", self.providers[0], error)
            self.providers = ["CPUExecutionProvider"]
            app = self._load(model_dir, self.providers)

        app.prepare(ctx_id=0, det_thresh=rec.det_threshold, det_size=(rec.det_size, rec.det_size))
        self._detector = app.det_model
        self._recognizer = app.models["recognition"]

    @staticmethod
    def _load(model_dir: Path, providers: list[str]) -> FaceAnalysis:
        return FaceAnalysis(
            name=str(model_dir),
            allowed_modules=["detection", "recognition"],
            providers=providers,
        )

    def analyze(self, image: np.ndarray, quality_gate: float | None = None) -> list[DetectedFace]:
        """Detect every face in a BGR image; embed those that pass the quality gate."""
        gate = self.quality_gate if quality_gate is None else quality_gate
        boxes, landmarks = self._detector.detect(image, max_num=0)
        faces = []
        for box, kps in zip(boxes, landmarks if landmarks is not None else [], strict=False):
            crop = face_align.norm_crop(image, landmark=kps)
            iod = interocular_distance(kps)
            quality = quality_score(float(box[4]), iod, sharpness(crop))
            embedding = self.embed_crop(crop) if quality >= gate else None
            faces.append(
                DetectedFace(
                    bbox=tuple(int(round(v)) for v in box[:4]),
                    landmarks=kps,
                    det_score=float(box[4]),
                    interocular_px=iod,
                    quality=quality,
                    embedding=embedding,
                )
            )
        return faces

    def embed_crop(self, aligned_crop: np.ndarray) -> np.ndarray:
        """Unit-norm 512-d embedding of a 112x112 aligned BGR face crop."""
        vector = self._recognizer.get_feat(aligned_crop).flatten().astype(np.float32)
        return vector / np.linalg.norm(vector)

    def largest_face(self, image: np.ndarray) -> DetectedFace | None:
        """The biggest face in the image, embedded regardless of the quality gate."""
        faces = self.analyze(image, quality_gate=0.0)
        return max(faces, key=lambda f: f.area, default=None)


def load_image(path: Path) -> np.ndarray:
    image = cv2.imread(str(path))
    if image is None:
        raise ValueError(f"Could not read image: {path}")
    return image
