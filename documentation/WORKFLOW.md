# SPYDER — Project Workflow

**SEE. IDENTIFY. INVESTIGATE.**

One shot person identification from low resolution surveillance video using deep face embeddings and vector similarity search.

| Document | Purpose |
|---|---|
| [`sic_proposal_ai.pdf`](./sic_proposal_ai.pdf) | Original proposal. The problem statement is fixed, but tools and techniques may adapt. |
| `WORKFLOW.md` (this file) | How we build it: decisions, architecture, milestones, evaluation. |
| [`design/prototype/`](./design/prototype/) | Interactive UI prototype the frontend was built from. |
| [`assets/spyder-logo.png`](./assets/spyder-logo.png) | Logo and the source of the colour palette. |

---

## 1. Decisions log (from the planning session, 2026-10-18)

| # | Decision |
|---|---|
| D1 | The **problem statement is fixed**; tools and techniques may change. Changes are recorded as ADRs in `documentation/decisions/`. |
| D2 | **No calendar.** Work follows ordered milestones with exit gates (§8), in standard professional order. |
| D3 | Hardware: **MacBook Air M2, 16 GB / 256 GB** plus **free Google Colab**. The college GPU may be used later. |
| D4 | **Inference only.** No training or fine-tuning; all models are pretrained. The friends gallery is used only to tune settings (K, quality gate, τ) on a validation split and to report results on a test split. |
| D5 | If time runs short, protect the degradation curves (E2) and calibration (E6). Cut in this order: ONVIF → QMUL-SurvFace → PAR polish → stream robustness. |
| D6 | Volunteers: target 30–40, **minimum 25**, recruited from classmates with written consent. TinyFace makes up the rest of the mated searches. |
| D7 | Private GitHub repo with Aman and Ayush as collaborators. **Data never goes public.** |
| D8 | **Ankit writes all code.** Aman and Ayush review, research, help collect data and run experiments. The code must be clean, readable and easy to install. |
| D9 | Environment: `uv` + Python 3.11 + project `.venv`; `onnxruntime` (CoreML/CPU), PyTorch MPS, `faiss-cpu`. A single `device` config key switches between `mps`, `cuda` and `cpu`. |
| D10 | **Data lives only on Ankit's machine.** Colab gets only public benchmark data (TinyFace), and only embeddings come back. |
| D11 | Rollout of sources: **MVP = recorded video replayed live + Mac built-in camera** → later an Android phone as a simulated CCTV camera (IP Webcam app) → later real CCTV over RTSP. |
| D12 | **Track-level matching.** A face tracker groups frames, so one person walking past counts as one candidate, represented by their best frame. |
| D13 | E9 (super-resolution before embedding) is a **stretch** experiment. |
| D14 | Subgroups reported: self-reported **gender** and **eyewear** only, both optional, with group sizes stated. |
| D15 | Distractors / non-mated set: the **TinyFace distractor set**. |
| D16 | Language: enrolled people are **subjects**, and matches are **"CANDIDATE MATCH — UNVERIFIED"**. No "criminal" framing anywhere in the code, UI or report. |
| D17 | Frontend: **React + TypeScript + Vite + Tailwind + Framer Motion**. Backend: **FastAPI** with REST, WebSocket (alerts, progress) and MJPEG (video). |
| D18 | Enrolment is **one photo by default** (one shot). Using several photos is an experiment (E3b), not the default. |
| D19 | Alerts: **one per track**, updated in place with the best frame, with a **60 s cooldown** per subject per source. |
| D20 | Web lookup of matched people is **future work only**, never built. |
| D21 | Name: **SPYDER**. Python package `spyderweb`; CLI commands `spyderweb` and `spydercam` (live shortcut). Both names were confirmed free on PyPI. |
| D22 | **Quick-scan:** a photo uploaded during a live session is armed on the live feeds **from that moment on** (past live footage is not stored, so it isn't searched). The operator can then choose recorded videos to scan as well. |
| D23 | **Minimal storage + garbage collection.** No raw live video is stored. Non-matching live faces are discarded immediately, and only alert evidence persists. Recorded-video indexes are a cache that gets purged. |
| D24 | Default recognizer is **ArcFace R50** (InsightFace `buffalo_l`: SCRFD-10G detector + `w600k_r50`), not R100. Only the two needed ONNX files are kept, checksum-pinned. |
| D25 | `device: auto` → CoreML on Mac (~5× faster than CPU on the M2: 82 vs 431 ms per 1280×886 frame), CUDA if present, else CPU. Falls back to CPU if CoreML fails to start. |
| D26 | Match threshold is a **provisional fixed 0.36** until calibration in M5. Face quality is a provisional heuristic (detector score × size × sharpness) until ADR-002 / E4. |
| D27 | An alert's best face is replaced only on a clear improvement (similarity +0.02, or quality +5% at similar similarity) so frame jitter doesn't rewrite evidence; alert stats (frames seen, time in view) are still updated on every sighting. |
| D28 | SFace runs via OpenCV (128-d); AdaFace runs from an ONNX export made once on Colab (`scripts/export_adaface_onnx.py`) so PyTorch is never needed locally. Templates are stored **per model** and rebuilt from the stored reference photo when the model changes. |
| D29 | Calibration is saved only when there are enough non-mated searches (≥ 10 / FPIR) unless `--allow-unreliable`; an unreliable calibration is never used for matching. |
| D30 | Appearance description (ADR-003) v1 = dominant clothing colour from body regions estimated from the face box (no download, explainable); refuses below threshold. A learned PAR model can replace it behind `describe()`. |
| D31 | Live alerts: one alert manager per source survives replay loops and reconnects; cooldowns use the wall clock; alert numbers come from one shared sequence. Replayed recordings loop like a CCTV feed. |
| D32 | Reusable evaluation code lives in the package (`spyderweb.evaluation`: metrics, degradation, gallery, protocol, TinyFace, super-resolution); `eval/experiments/` only holds the E1–E9 scripts. |
| D33 | AdaFace is exported with a **fixed batch of 1**: CoreML runs it at ~5 ms per face on the M2 versus ~190 ms for a dynamic-batch export (identical outputs, max difference 1e-6 vs PyTorch). First check on 6 faces shrunk to 24 px: AdaFace kept the same person at 0.74 (ArcFace 0.66, SFace 0.71) with strangers at most 0.18 — to be confirmed by E2. |

---

## Status (2026-10-19)

| Milestone | Status |
|---|---|
| M0 Foundations | ✅ done |
| M1 Thin slice (enrol → index → scan) | ✅ built and tested on public sample data · ⏳ real-clip check pending |
| M2 Live Watch | ✅ built and tested on replayed video · ⏳ Mac camera check pending |
| M3 Data collection | ⏳ volunteers to record (`data/gallery/` layout in `spyderweb/evaluation/gallery.py`) |
| M4 Multi-model + degradation | ✅ ArcFace, SFace, AdaFace (exported and verified 2026-11-01) |
| M5 Calibration + metrics | ✅ built and unit-tested · ⏳ needs the gallery |
| M6 API, UI, quick scan, descriptions | ✅ full UI on the real API, verified end to end in a browser |
| M7 Experiments E1–E9 | ✅ scripts run end to end on a synthetic mini-gallery · ⏳ real runs need M3 |

---

## 2. Operating modes

SPYDER has two modes that share one perception and embedding pipeline.

### 2.1 Live Watch (watchlist)
Sources are a recorded video replayed at real-time speed (labelled REPLAY), the Mac camera, and later an Android phone or CCTV.

```
frame (sampled, ~5 fps on M2)
  → detect faces (RetinaFace)
  → track (IoU / ByteTrack)          ─ one track per person in view
  → quality gate (FIQA) ── fail ──► drop
  → align + embed (unit vector)
  → compare with ARMED templates      ─ small matrix product, no FAISS needed
      track best score ≥ τ ?
        no  → discard embedding (nothing stored)
        yes → create / update ALERT for (track, subject)
              → PAR on person region → attributes
              → push over WebSocket → UI popup
              → store evidence: best crop, one context frame, scores, attributes
              → audit log
```

Templates are armed from saved subjects (the watchlist) or from a **quick-scan photo** dropped in mid-session.

### 2.2 Recorded Scan (retrospective search)
The operator chooses a subject or drops a photo, then picks one or more recorded videos.

```
recorded video
  → (if not cached) index: detect → track → gate → embed → FAISS IndexFlatIP per (video, model)
  → search template, top R tracks
      best score ≥ τ ?  → ranked candidate tracks + PAR + timeline markers
      else             → "NO MATCH ABOVE THRESHOLD" (best score vs τ, faces searched)
  → audit log
```

### 2.3 Hard rules (enforced in code and covered by tests)
1. The quality gate runs **before** embedding, so rejected crops are never embedded or stored.
2. Description (PAR) runs **only above τ**. `describe()` raises if called below τ.
3. τ is **calibrated per model** and never compared across models.
4. Every enrol, quick-scan, search, confirm and reject action is written to the append-only audit log.

---

## 3. Architecture

```
┌──────────────────────── frontend/ (React + TS) ────────────────────────┐
│ Command Centre · Alerts · Watchlist · Enrol · Recorded Scan · Sources  │
│ Calibration · Audit log                                                │
└──────────▲ REST ─────────────▲ WebSocket (alerts, progress) ─▲ MJPEG ──┘
           │                   │                              │
┌──────────┴───────────────────┴──── spyderweb.api (FastAPI) ─┴──────────┐
│ routes: subjects, quickscan, sources, scans, alerts, audit, settings   │
└──────────┬─────────────────────────────────────────────────────────────┘
           │
   ┌───────┴────────┬──────────────┬────────────────┬──────────────┐
   │ sources        │ pipeline     │ watch          │ retrieval    │
   │ replay/webcam/ │ detect·track │ armed templates│ FAISS index  │
   │ stream         │ gate·embed   │ alert manager  │ search · τ   │
   └────────────────┴──────────────┴────────────────┴──────────────┘
           │                                   │
   ┌───────┴───────────┐               ┌───────┴──────────┐
   │ description (PAR) │               │ storage (SQLite) │
   └───────────────────┘               │ + GC             │
                                       └──────────────────┘
```

Live sources run in a background worker per source, with a bounded frame queue (drop the oldest frame when full) so the UI never lags behind real time.

---

## 4. Repository layout

```
sic_project/
├── documentation/
│   ├── sic_proposal_ai.pdf
│   ├── WORKFLOW.md
│   ├── assets/spyder-logo.png
│   ├── decisions/            ADR-NNN-title.md
│   ├── consent/              consent form, data handling procedure
│   └── meetings/             YYYY-MM-DD.md
├── src/spyderweb/
│   ├── config.py             typed config loaded from configs/*.yaml
│   ├── types.py              shared dataclasses (§5)
│   ├── sources/              replay.py, webcam.py, stream.py  (FrameSource)
│   ├── perception/           detector.py, align.py, quality.py
│   ├── tracking/             tracker.py
│   ├── embedding/            base.py, arcface.py, sface.py, adaface.py
│   ├── enrolment/            augment.py, template.py
│   ├── retrieval/            index.py, search.py, threshold.py
│   ├── watch/                watchlist.py, alerts.py
│   ├── description/          person_region.py, par.py
│   ├── storage/              db.py, repositories.py, gc.py
│   ├── api/                  app.py, routes/, ws.py, mjpeg.py
│   └── cli.py                Typer app: spyderweb …
├── frontend/                 React app
├── eval/
│   ├── degradation/          parameterised chain
│   ├── metrics/              fpir.py, fnir.py, cmc.py, erc.py
│   ├── protocols/            split.json, mated / non-mated lists
│   ├── experiments/          e1_baseline.py … e9_superres.py
│   └── results/              CSV + PNG (committed), raw/ (ignored)
├── configs/                  default.yaml, sweeps/*.yaml
├── scripts/                  download_models.sh, colab/ notebooks
├── tests/
├── data/                     gitignored: gallery/, benchmarks/, cache/, evidence/
├── models/                   gitignored: downloaded weights
├── pyproject.toml
└── README.md
```

---

## 5. Core data contracts

```python
@dataclass(frozen=True)
class Frame:
    source_id: str
    index: int
    timestamp_s: float
    image: np.ndarray  # BGR uint8


@dataclass(frozen=True)
class FaceObservation:
    source_id: str
    frame_index: int
    timestamp_s: float
    track_id: int
    bbox: tuple[int, int, int, int]
    landmarks: np.ndarray  # (5, 2)
    det_score: float
    interocular_px: float
    quality: float


@dataclass(frozen=True)
class Template:
    template_id: str  # subject id or quick-scan id
    model_name: str
    n_photos: int
    k_views: int
    vector: np.ndarray  # (512,), unit norm


@dataclass(frozen=True)
class TrackCandidate:
    source_id: str
    track_id: int
    best_frame_index: int
    best_timestamp_s: float
    score: float  # max cosine over the track's frames
    quality: float
    rank: int


@dataclass(frozen=True)
class SearchResult:
    search_id: str
    template_id: str
    model_name: str
    threshold: float
    target_fpir: float
    candidates: list[TrackCandidate]  # empty ⇒ explicit no match
    faces_searched: int
```

SQLite tables: `subjects`, `subject_photos`, `quickscans`, `sources`, `alerts`, `alert_attributes`, `audit` (append-only), `index_cache`.

---

## 6. Storage and garbage collection

| Data | Kept? | Lifetime |
|---|---|---|
| Raw live video | **Never stored** | — |
| Live embeddings that match nothing | **Discarded** immediately | — |
| Alert evidence (best crop, one context frame, scores, attributes) | Yes | until the alert is resolved + 7 days (configurable) |
| Quick-scan photo + template | Yes | until session end, unless saved as a subject |
| Subject photos + templates | Yes | until the subject is deleted |
| Recorded-video FAISS index + metadata | Cache | LRU, total size cap (default 2 GB) and max age (default 7 days) |
| Audit log | Yes | kept for the whole project (text only, no images) |
| Volunteer gallery | Yes, local | **deleted at project end** |

`spyderweb gc` runs the purge and also runs automatically when the server starts. The GC module has tests.

---

## 7. Models and tools

| Stage | Default | Alternatives / notes |
|---|---|---|
| Detection + landmarks | RetinaFace (InsightFace `buffalo_l`) | SCRFD, also in InsightFace |
| Tracking | IoU tracker | ByteTrack if the IoU tracker fragments tracks |
| Quality (FIQA) | AdaFace feature norm or CR-FIQA | ADR-002 |
| Embedding | **ArcFace R100** (InsightFace) | **SFace** (OpenCV Zoo ONNX), **AdaFace IR-101** (mk-minchul, PyTorch). These two are *not* in InsightFace and need their own wrappers. |
| Index | FAISS `IndexFlatIP` + `IndexIDMap` | exact search is enough at our scale |
| Person region for PAR | YOLO person box containing the face | fixed body-ratio expansion of the face box as a fallback (ADR-003) |
| PAR | pretrained PA-100K model | attributes below a confidence floor are hidden |
| Super-resolution (E9) | CodeFormer / GFPGAN | stretch only |
| Backend | FastAPI, Uvicorn, Typer, Pydantic | |
| Frontend | React, TS, Vite, Tailwind, Framer Motion | |
| Storage | SQLite (via SQLModel or plain `sqlite3`) | |
| Quality tooling | `ruff`, `pytest`, `pre-commit`, type hints | |

Licence note: InsightFace pretrained weights are for **non-commercial research use only**. The README must say so.

---

## 8. Milestones and gates

Milestones are done strictly in order. A gate must pass before the next milestone starts, except data collection, which runs in parallel from M0.

### M0 — Foundations
- `pyproject.toml` with `uv`, a `.venv`, `ruff`, `pytest`, pre-commit, and a CI workflow (lint + tests).
- `configs/default.yaml` and a typed `config.py`; `types.py` with the §5 contracts.
- `scripts/download_models.sh` (with checksums).
- README quickstart.
- Consent form + data handling procedure drafted. **QMUL-SurvFace access requested.** TinyFace downloaded.

**Gate M0:** a fresh clone, then `uv sync`, then `spyderweb --help` works on a teammate's machine.

### M1 — Thin vertical slice (ArcFace only, recorded video, CLI)
- `ReplaySource` → detect → track → gate → embed → FAISS → enrol (1 photo, K=1) → search → fixed τ.
- `spyderweb enrol photo.jpg --name "Test A"`, `spyderweb scan video.mp4 --subject SUB-0001`.
- Unit tests for each stage plus one end-to-end test on a 10-second sample clip.

**Gate M1:** finds Ankit in a self-recorded clip and returns "no match" for a clip without him.

### M2 — Live Watch (CLI)
- `WebcamSource` + `ReplaySource` in real-time mode, background worker, bounded queue.
- Watchlist matcher, alert manager (per track, cooldown), evidence storage, audit log, GC.
- `spydercam --source mac` prints alerts to the terminal.

**Gate M2:** walking into the Mac camera raises exactly one alert per pass, and nothing is stored for non-matching faces.

### M3 — Data collection complete (parallel track, everyone)
- Consent signed **before** recording.
- Per volunteer: 1 reference photo + clips at 3 distances (~2, 5, 10 m) × 2 lighting conditions, from a phone mounted ~2.5 m high and angled down. A few multi-person clips with annotated tracks.
- Pseudonymous IDs; optional gender and eyewear fields.
- Validation / test split (~30 / 70 by volunteer) frozen in `eval/protocols/split.json`.

**Gate M3:** ≥ 25 volunteers, split frozen, consent forms filed offline.

### M4 — Multi-model, enrolment, degradation
- SFace and AdaFace wrappers. Each is verified on LFW pairs against its published accuracy, to catch preprocessing mismatches.
- Augmented enrolment (K ∈ {1, 5, 10, 20}) and an optional multi-photo template.
- Degradation chain (§9.2), deterministic and seeded, configured by YAML.

**Gate M4:** one command embeds the gallery under any degradation config with any of the three models.

### M5 — Calibration and metrics
- Non-mated **track-level** searches from validation volunteers withheld from the gallery + TinyFace distractors.
- τ = the `(1 − target FPIR)` quantile of non-mated **track-best** scores, per model and per gate setting. (Live matching takes the max over many frames, so calibrating on single frames would understate false positives.)
- FPIR, FNIR, CMC and ERC implemented and unit tested against hand-computed examples.

**Gate M5:** τ is derived from data with the number of non-mated searches stated, and FNIR@FPIR is reported for the clean baseline.

### M6 — API, frontend, quick-scan, PAR
- FastAPI routes, WebSocket alerts and progress, MJPEG for live tiles.
- Frontend built from the UI prototype and wired to the API.
- Quick-scan (arm live from now, plus an optional recorded scan).
- PAR with the abstention rule; the confirm / reject / escalate flow.

**Gate M6:** the full demo works in the browser with a REPLAY source and the Mac camera, including a quick-scan, an alert popup, a recorded scan with a match, and a recorded scan with "no match".

### M7 — Evaluation, report, presentation
- Run E1–E8 (§9.3), plus E9 if there is time.
- Choose the default model from the E2 results (ADR).
- Final report, slides, recorded demo video.
- **Delete the volunteer data** and write a dated deletion note in `documentation/`.

### Later (after the MVP)
- Android phone as a camera (IP Webcam app, HTTP/RTSP URL), using the same `StreamSource`.
- Real CCTV over RTSP, with ONVIF discovery where supported.
- Future work, report only: web lookup of matched people (with the legal and privacy discussion).

---

## 9. Evaluation protocol

### 9.1 Searches
- **Mated:** each test volunteer's reference photo searched against footage containing them.
- **Non-mated:** templates of people absent from the searched footage (withheld volunteers + TinyFace distractors). Estimating FPIR = 1% needs ≳ 1,000 searches, and 0.1% needs ≳ 10,000.
- All metrics are computed at **track level**.

### 9.2 Degradation sweep (one parameter at a time; the others stay clean)

| Parameter | Levels |
|---|---|
| Interocular distance (px) | 64, 48, 32, 24, 16, 12, 8 |
| Motion blur kernel (px) | 0, 3, 5, 9, 15 |
| Sensor noise σ | 0, 5, 10, 20 |
| JPEG quality | 95, 70, 50, 30, 15 |
| Illumination gain | 1.0, 0.6, 0.4, 0.2 |
| Pose (yaw bins from landmarks) | 0–15°, 15–30°, 30–45°, >45° |

Detection rate is reported **separately** from recognition FNIR, so a missing face isn't counted as a recognition failure.

### 9.3 Experiments

| # | Experiment | Output |
|---|---|---|
| E1 | Clean baseline, 3 models, K=1 | FNIR@FPIR, CMC |
| E2 | Degradation sweep × 3 models | FNIR@FPIR vs each parameter (**main result**) |
| E3 | K ∈ {1, 5, 10, 20} at 2–3 degradation levels | effect of augmented enrolment |
| E3b | 1 photo vs 3 photos | effect of multi-photo enrolment (experimental) |
| E4 | Quality gate sweep | ERC per model |
| E5 | TinyFace (+ QMUL-SurvFace if approved) | native vs synthetic; report the divergence |
| E6 | τ from validation applied to test | achieved FPIR vs target FPIR, abstention rate |
| E7 | Subgroups (gender, eyewear) | FPIR / FNIR with group sizes |
| E8 | Throughput on the M2 | fps for live, time to index 1 h, search latency p50/p95 |
| E9 | Super-resolution before embedding (stretch) | FNIR change **and** FPIR change |

Compute: gallery experiments run on the Mac (the data stays local). Embedding TinyFace and the distractors runs on Colab, and the `.npy` embeddings come back.

Every result CSV header records the git commit, config path, seed and model.

---

## 10. Code standards

- **Readable first.** Small modules, one responsibility each; names over comments; docstrings on public functions; type hints everywhere.
- **One way to run things:** `uv sync` → `spyderweb …` / `spydercam …`. No ad-hoc scripts in the README.
- **Config, not constants:** thresholds, K, fps, paths and model all come from `configs/*.yaml`.
- **Tests:** unit tests per module; an end-to-end test on a tiny sample clip; tests for the hard rules in §2.3 and the GC.
- **Lint and format:** `ruff check` + `ruff format`, enforced by pre-commit and CI.
- **Git:** `main` protected. Branches are `feat/…`, `fix/…`, `exp/E2-blur`. Commit subjects are short and imperative. Aman or Ayush reviews each PR.
- **Decisions:** anything that changes a reported number or the architecture gets an ADR.
- **Never commit:** `data/`, `models/`, videos, embeddings, databases, consent scans, `.env`.

---

## 11. Ethics and data handling

- [ ] Signed consent before any recording, covering capture, storage, the optional fields and deletion.
- [ ] Data only on Ankit's local disk, never in cloud sync folders and never on Colab.
- [ ] Pseudonymous IDs; the name mapping is kept offline.
- [ ] No real persons of interest; no police databases; no web lookup.
- [ ] The UI always shows "candidate" / "unverified", the score, τ and quality, and the footer disclaimer.
- [ ] No raw live video is stored; GC runs on startup.
- [ ] Report figures show only volunteers who consented to appear, or are blurred.
- [ ] Volunteer data is deleted at the end of the project, with a dated note.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| M2 too slow for live at 5 fps with three models | Live uses one model (chosen after E2); throttle the fps; CoreML execution provider |
| 256 GB disk fills | Index cache cap + GC; benchmarks on an external drive if needed |
| QMUL-SurvFace not approved | TinyFace alone covers E5 |
| Few volunteers | Minimum of 25; TinyFace mated identities supplement them |
| Too few non-mated searches for low FPIR | Use TinyFace distractors; state the count next to each FPIR |
| AdaFace / SFace preprocessing mismatch | Verify on LFW before the sweeps |
| Tiny faces not detected | Report detection rate separately |
| PAR unreliable on low-res bodies | Confidence floor; hide low-confidence attributes |
| Teammates can't install | Gate M0 is tested on their machines |
