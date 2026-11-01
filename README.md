<p align="center"><img src="documentation/assets/spyder-logo.png" alt="SPYDER" width="280"></p>

# SPYDER

**See. Identify. Investigate.** One shot person identification from low resolution surveillance video using deep face embeddings and vector similarity search.

SPYDER produces **investigative leads only**. Every candidate requires human verification.

Samsung Innovation Campus AI capstone · Pulchowk Campus · Aman Dhaubanjar, Ankit Pokhrel, Ayush Kumar Jha.

## Quickstart

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js 20+.

```bash
make setup                          # Python .venv + deps, frontend deps, git hooks
uv run spyderweb models download    # ArcFace + SFace + detector (~230 MB, checksum-verified)
make backend                        # API on http://127.0.0.1:8000  (docs at /docs)
make frontend                       # UI  on http://localhost:5173  (second terminal)
```

Open http://localhost:5173, sign in with an operator ID, then:

1. **Cameras → Laptop camera** (or **Recorded video** to replay a clip as a live feed).
2. **Add** → upload one clear photo of a consenting volunteer → **Arm subject**.
3. Walk past the camera: a **CANDIDATE MATCH — UNVERIFIED** popup appears. Hold to confirm or reject.
4. **Search** → pick the subject and recordings to search past footage.

## How it works

```
frame → detect (SCRFD) → track → quality gate → align + embed → compare
  live:     with armed templates → alert (one per appearance) + evidence; non-matches discarded
  recorded: FAISS index per video (cached) → ranked candidate tracks or "no match"
```

- **Models:** shared SCRFD detector; recognizers ArcFace R50 (default), SFace, AdaFace IR-101. AdaFace is exported once from the official checkpoint with `scripts/export_adaface_onnx.py` (instructions in the script) and placed in `models/adaface/`.
- **Threshold:** calibrated from strangers' scores at a target false-alarm rate (`spyderweb calibrate`); a provisional value (marked `*` in the UI) is used until then.
- **Storage:** no raw live video is kept; only alert evidence (best face + one frame) and an append-only activity log. `spyderweb gc` removes expired evidence and old caches.

Details, decisions and milestones: [`documentation/WORKFLOW.md`](documentation/WORKFLOW.md).

## Commands

| Command | What it does |
|---|---|
| `uv run spyderweb --help` | List all commands |
| `uv run spyderweb models download` / `models check --model sface` | Get models / check one loads |
| `uv run spyderweb enrol photo.jpg --name "Name"` | Add a subject from one photo |
| `uv run spyderweb subjects` | List subjects |
| `uv run spyderweb add-recording clip.mp4 --camera CAM-01` | Register a recording for the UI |
| `uv run spyderweb scan clip.mp4 --subject SUB-0001` | Search a recording (`--photo` to search without saving) |
| `uv run spydercam --source mac` | Live watch in the terminal (`mac`, a video file, or a stream URL) |
| `uv run spyderweb split` | Freeze the volunteer validation/test split (once) |
| `uv run spyderweb calibrate` | Set thresholds from the validation split |
| `uv run spyderweb log` / `gc` | Activity log / clean up expired data |
| `uv run spyderweb serve --config file.yaml` | API with a config override |
| `make test` / `make lint` | Tests and lint for backend and frontend |

## Experiments (E1–E9)

Need the volunteer gallery in `data/gallery/` (layout in `src/spyderweb/evaluation/gallery.py`) and a frozen split.

```bash
uv run spyderweb split && uv run spyderweb calibrate
uv run --group eval python eval/experiments/e1_baseline.py        # clean baseline, 3 models
uv run --group eval python eval/experiments/e2_degradation.py     # principal result
uv run --group eval python eval/experiments/e3_enrolment.py       # K views (--photos 1 3 for E3b)
uv run --group eval python eval/experiments/e4_quality_gate.py    # gate sweep + ERC
uv run --group eval python eval/experiments/e5_tinyface.py        # native low-res (data/benchmarks/tinyface)
uv run --group eval python eval/experiments/e6_calibration.py     # does τ hold on test?
uv run --group eval python eval/experiments/e7_subgroups.py       # gender / eyewear
uv run --group eval python eval/experiments/e8_throughput.py --video clip.mp4
uv run --group eval python eval/experiments/e9_superres.py        # stretch (--sr-model x.onnx)
```

Results (CSV with git commit + config header, and plots) go to `eval/results/`.

## Configuration

Defaults are in `configs/default.yaml`. Put personal overrides in `configs/local.yaml` (gitignored), or pass `--config path.yaml` to any command.

## Repository

```
src/spyderweb/   backend: perception, tracking, retrieval, watch, evaluation, api, cli
frontend/        React UI (talks to the API; live events over WebSocket)
eval/            experiment scripts and results
configs/         YAML configuration and degradation sweeps
scripts/         one-off tools (AdaFace ONNX export)
tests/           backend tests (model tests skip if models are not downloaded)
documentation/   proposal, workflow, UI prototype, decisions
```

## Data and licences

- `data/`, `models/`, videos and embeddings are never committed. Volunteer data stays on the collecting machine and is deleted at project end.
- InsightFace models: non-commercial research use only. SFace: Apache-2.0. AdaFace: MIT.
