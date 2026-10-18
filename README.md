<p align="center"><img src="documentation/assets/spyder-logo.png" alt="SPYDER" width="280"></p>

# SPYDER

**See. Identify. Investigate.** One shot person identification from low resolution surveillance video using deep face embeddings and vector similarity search.

SPYDER produces **investigative leads only**. Every candidate requires human verification.

Samsung Innovation Campus AI capstone · Pulchowk Campus · Aman Dhaubanjar, Ankit Pokhrel, Ayush Kumar Jha.

## Quickstart

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js 20+.

```bash
make setup      # Python .venv + backend deps, frontend deps, git hooks
uv run spyderweb models download   # face models (~190 MB, checksum-verified)
make backend    # API on http://127.0.0.1:8000  (docs at /docs)
make frontend   # UI  on http://localhost:5173  (in a second terminal)
```

Without `make`:

```bash
uv sync && (cd frontend && npm install)
uv run spyderweb serve
cd frontend && npm run dev
```

## Commands

| Command | What it does |
|---|---|
| `uv run spyderweb --help` | List all commands |
| `uv run spyderweb models download` | Download and verify the face models |
| `uv run spyderweb enrol photo.jpg --name "Name"` | Add a subject from one photo |
| `uv run spyderweb subjects` | List enrolled subjects |
| `uv run spyderweb scan video.mp4 --subject SUB-0001` | Search a recording (or `--photo` without saving) |
| `uv run spyderweb log` | Show the activity log |
| `uv run spyderweb serve` | Run the API server |
| `uv run spyderweb config` | Show the effective configuration |
| `uv run spydercam --source mac` | Live watch on the Mac camera; also a video file (REPLAY) or a stream URL |
| `uv run spydercam --source mac --photo face.jpg` | Live watch for an unsaved photo (quick scan) |
| `uv run spyderweb gc` | Delete expired alert evidence and old video caches |
| `make test` / `make lint` | Tests and lint for backend and frontend |

## UI demo mode

The UI ([Claude Design prototype](documentation/design/claude-design-prototype/)) currently runs on demo data so every screen can be shown before the pipeline exists. All fake data lives in `frontend/src/data/mock.ts` and the fake live events in `frontend/src/state/simulation.ts`. These are replaced by API calls milestone by milestone.

## Configuration

Defaults are in `configs/default.yaml`. Put personal overrides in `configs/local.yaml` (gitignored), or pass `--config path.yaml` to any command.

## Repository

```
src/spyderweb/   backend package (pipeline, API, CLI)
frontend/        React UI
configs/         YAML configuration
eval/            degradation, metrics, experiments
tests/           backend tests
documentation/   proposal, workflow, UI prompt, decisions
```

The plan, decisions and milestones are in [`documentation/WORKFLOW.md`](documentation/WORKFLOW.md).

## Data and licences

- `data/`, `models/`, videos and embeddings are never committed. Volunteer data stays on the collecting machine and is deleted at project end.
- InsightFace pretrained models are licensed for **non-commercial research use only**.
