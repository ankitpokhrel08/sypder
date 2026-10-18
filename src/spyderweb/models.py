"""Pretrained model registry: where each model comes from and how to verify it.

Only the files SPYDER actually uses are extracted, and each is checked against a
pinned SHA-256 so every teammate runs byte-identical weights.

InsightFace pretrained models are licensed for non-commercial research use only.
"""

from __future__ import annotations

import hashlib
import shutil
import tempfile
import urllib.request
import zipfile
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class ModelFile:
    name: str
    sha256: str


@dataclass(frozen=True)
class ModelPack:
    name: str
    url: str
    detector: ModelFile
    recognizer: ModelFile

    @property
    def files(self) -> tuple[ModelFile, ...]:
        return (self.detector, self.recognizer)


BUFFALO_L = ModelPack(
    name="buffalo_l",
    url="https://github.com/deepinsight/insightface/releases/download/model-zoo/buffalo_l.zip",
    # SCRFD-10G face detector with 5 landmarks.
    detector=ModelFile(
        "det_10g.onnx", "5838f7fe053675b1c7a08b633df49e7af5495cee0493c7dcf6697200b85b5b91"
    ),
    # ArcFace ResNet-50 trained on WebFace600K, 512-d embeddings.
    recognizer=ModelFile(
        "w600k_r50.onnx", "4c06341c33c2ca1f86781dab0e829f88ad5b64be9fba56e56bc9ebdefc619e43"
    ),
)

# Recognition model name in config -> pack that provides it.
PACKS = {"arcface_r50": BUFFALO_L}


class ModelNotFoundError(RuntimeError):
    pass


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def pack_dir(models_dir: Path, pack: ModelPack) -> Path:
    return models_dir / pack.name


def missing_files(models_dir: Path, pack: ModelPack) -> list[str]:
    folder = pack_dir(models_dir, pack)
    return [f.name for f in pack.files if not (folder / f.name).exists()]


def require_pack(models_dir: Path, model_name: str) -> Path:
    """Return the folder holding the model files, or explain how to download them."""
    if model_name not in PACKS:
        raise ModelNotFoundError(f"Model {model_name!r} is not available yet.")
    pack = PACKS[model_name]
    if missing := missing_files(models_dir, pack):
        raise ModelNotFoundError(
            f"Missing model files {missing}. Run: uv run spyderweb models download"
        )
    return pack_dir(models_dir, pack)


def download_pack(models_dir: Path, pack: ModelPack, log=print) -> Path:
    """Download the pack zip, extract and verify only the files we need, delete the zip."""
    target = pack_dir(models_dir, pack)
    target.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / f"{pack.name}.zip"
        log(f"Downloading {pack.url}")
        with urllib.request.urlopen(pack.url) as response, archive.open("wb") as out:
            shutil.copyfileobj(response, out)

        with zipfile.ZipFile(archive) as zf:
            members = {Path(m).name: m for m in zf.namelist()}
            for file in pack.files:
                if file.name not in members:
                    raise ModelNotFoundError(f"{file.name} not found in {pack.url}")
                with zf.open(members[file.name]) as src, (target / file.name).open("wb") as dst:
                    shutil.copyfileobj(src, dst)

    verify_pack(models_dir, pack)
    log(f"Saved and verified {', '.join(f.name for f in pack.files)} in {target}")
    return target


def verify_pack(models_dir: Path, pack: ModelPack) -> None:
    folder = pack_dir(models_dir, pack)
    for file in pack.files:
        actual = sha256_of(folder / file.name)
        if actual != file.sha256:
            raise ModelNotFoundError(
                f"Checksum mismatch for {file.name}: expected {file.sha256}, got {actual}"
            )
