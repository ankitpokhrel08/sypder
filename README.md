<p align="center">
  <img src="documentation/assets/spyder-logo-banner.png" alt="SPYDER: see, identify, investigate" width="360">
</p>

<p align="center">
  <b>One-shot person identification from low-resolution surveillance video.</b><br>
  One photo to enrol · live CCTV and recorded footage · no retraining per person
</p>

<p align="center">
  <a href="#results">Results</a> ·
  <a href="#chokepoint-real-cctv-video">ChokePoint</a> ·
  <a href="#run">Run</a> ·
  <a href="documentation/benchmarks.html">Benchmarks page</a> ·
  <a href="documentation/SPYDER_final_report.pdf">Final report</a>
</p>

Enrol a person from one photo; SPYDER watches live cameras (laptop, RTSP CCTV, phone) and searches recorded footage, raising a candidate match with evidence. Nothing is retrained per person.

Output is an **investigative lead**, never a decision: every match is unverified until a human confirms it.

![The SPYDER framework on real ChokePoint CCTV footage: one-shot enrolment, detection, quality gate and tracking, then matching against the watchlist](documentation/figures/spyder_framework_flat.png)

## Pipeline

```
frame (5 fps) → SCRFD-10G (640², 5 landmarks) → IoU tracker → quality gate
  → similarity align 112×112 → embed (L2-normalised) → cosine vs templates
live:     s = T·e over armed templates, ≥ τ → one alert per appearance + evidence
recorded: FAISS inner-product index per video (cached) → best score per track, or "no match"
```

- **Quality:** `Q = det_conf × min(IOD/32, 1) × min(sharpness/150, 1)`; faces below `Q_min` are not embedded.
- **Enrolment:** largest face of one photo, optionally K augmented views (scale, blur, gain, ±8°); template = normalised mean.
- **Threshold:** τ = (1 − FPIR) quantile of non-mated scores, accepted only with ≥ 10/FPIR searches. Uncalibrated τ is shown as provisional.
- **Live sources:** OpenCV/FFmpeg; RTSP over TCP. Hikvision/Dahua paths are built from IP, login and channel; credentials are stripped from names, logs and errors. Mirror / rotate 180° is applied before detection.

![SCRFD detection, 5-point landmarks and aligned 112×112 crops with IOD and quality score on a ChokePoint CCTV frame](documentation/assets/detection-demo.jpg)

| Model | Params | ONNX | Output | CoreML / CPU (M2) |
|---|---|---|---|---|
| SCRFD-10G | 4.23 M | 16.9 MB | boxes + 5 pts | 17.8 / 90.7 ms per frame |
| ArcFace R50 (default) | 43.59 M | 174.4 MB | 512-d | 3.2 / 51.3 ms per face |
| SFace | 9.67 M | 38.7 MB | 128-d | 4.7 / 4.6 ms per face |
| AdaFace IR-101 | 65.15 M | 260.7 MB | 512-d | 4.4 / 97.8 ms per face |

## Results

All numbers come from the app's own detector, alignment and embedders, on a MacBook Air M2.

### SCface: distance and infrared

130 subjects, one mugshot each, 2,730 probes from real surveillance cameras. Rank-1 (%):

![SCface rank-1 by distance and in infrared](documentation/figures/scface_rank1.png)

| Probe | ArcFace R50 | SFace | AdaFace IR-101 |
|---|---|---|---|
| 1.0 m | 100.0 | 99.7 | **100.0** |
| 2.6 m | 99.5 | 96.2 | **100.0** |
| 4.2 m (~12 px IOD) | 86.2 | 53.4 | **89.7** |
| All visible cams | 95.2 | 83.1 | **96.6** |
| Infrared | 74.1 | 46.5 | **76.2** |

Faces were detected in 100% (visible) and 99.5% (IR) of probes. Open set, with half the subjects as strangers and the mean of 10 splits, AdaFace reaches TPIR 99.9 / 97.1% at FPIR 1% for 1.0 / 2.6 m.

### LFW: degraded probes

6,000 pairs, 10-fold. The enrolment image stays clean and only the probe is degraded.

![LFW accuracy with a clean enrolment photo and a degraded probe](documentation/figures/lfw_bars.png)

| Probe | ArcFace R50 | SFace | AdaFace IR-101 |
|---|---|---|---|
| Clean | **99.82** | 99.55 | 99.80 |
| IOD 8 px | 99.58 | 98.69 | **99.70** |
| Motion blur 15 px | 98.77 | 97.21 | **99.34** |
| Noise σ 20 | 99.68 | 98.92 | **99.76** |
| JPEG q15 | 99.75 | 99.18 | **99.75** |
| 20% light | 99.78 | 99.36 | **99.80** |

### ChokePoint: real CCTV video

[ChokePoint](https://arma.sourceforge.net/chokepoint/) films people walking naturally through two doorways with three ceiling cameras (800×600, 30 fps), with ground-truth eyes and identity in every frame. Each person is enrolled from **one still photo** and searched for in all 72 annotated sequences (both portals, sessions 1–4, all cameras): 1,281 walk-throughs and 12,045 annotated faces, through the complete SPYDER video path (SCRFD → IoU tracker → quality gate → embedder). Nothing is trained or tuned on ChokePoint.

![ChokePoint people: the one enrolment still, a CCTV frame with SPYDER's detection, and aligned face crops as they walk in, with IOD, quality and cosine to the still](documentation/figures/e15_samples.jpg)

| ArcFace R50 / SFace / AdaFace IR-101 | Result |
|---|---|
| Faces detected | 99.98% of annotated faces |
| People identified (rank-1, per walk-through) | 100 / 100 / 100% |
| Strangers alerting at the default τ = 0.36 (fixed before seeing the data; half the people as strangers, 10 splits) | 1.4 / 5.6 / 1.6%, no alert named the wrong person |
| τ set on one portal, used on the other (target 5% strangers) | 4.7 / 5.0 / 5.1% strangers, TPIR 100 / 99.8 / 100% |

![Alerts per person walking past at τ = 0.36](documentation/figures/e15_alerts.png)

The tracker never mixed two people (track purity 100%), but at IoU ≥ 0.3 one walk-through splits into about 5.6 tracks, so one person raises several alerts; a looser IoU ≥ 0.1 halves that. The quality gate trades recall for fewer stranger alerts:

![Quality gate: people identified vs strangers alerting](documentation/figures/e15_gate.png)

ChokePoint is close to saturated for identification (29 people, indoor light); it shows the pipeline works end to end on real video, while SCface separates the models. Full write-up: [SPYDER_chokepoint_evaluation.pdf](documentation/SPYDER_chokepoint_evaluation.pdf).

### Vector search

241,453 real 512-d face embeddings, one query at a time, one core.

![Query time vs index size for exact and approximate search](documentation/figures/vector_search.png)

| Index | 10k | 100k | 241k | Recall@10 | Memory |
|---|---|---|---|---|---|
| Flat (exact, default) | 0.42 ms | 4.93 ms | 12.24 ms | 1.000 | 495 MB |
| HNSW32, ef 128 | 0.27 ms | 0.60 ms | 0.65 ms | 0.985 | 560 MB |
| IVF, nprobe 64 | 0.15 ms | 0.44 ms | 0.70 ms | 0.949 | 501 MB |

### Live CCTV and throughput

**Live CCTV:** a Hikvision IP camera over RTSP (704×576, H.264). An enrolled subject was identified live at cosine 0.50 against τ = 0.36 (ArcFace), tracked for 44 frames over 14.7 s, with one alert raised and its evidence saved.

**Throughput:** recorded video is indexed about 7.5× faster than real time; live feeds are displayed at the camera's frame rate while recognition runs at 5 fps.

AdaFace IR-101 is the most robust model at range, in IR and under blur. ArcFace R50 is the fastest per face.

## Run

Needs [uv](https://docs.astral.sh/uv/) and Node 20+.

```bash
make setup                          # .venv, frontend deps, git hooks
uv run spyderweb models download    # SCRFD + ArcFace + SFace (~230 MB, sha256-checked)
make backend                        # API  :8000  (/docs)
make frontend                       # UI   :5173
```

AdaFace is exported once from the official checkpoint with `scripts/export_adaface_onnx.py` into `models/adaface/`.

In the UI: **Cameras** (laptop / recorded / CCTV RTSP) → **Add** one photo → **Arm** → walk past the camera → review the alert. **Search** scans recordings.

## CLI

| Command | |
|---|---|
| `spyderweb models download` / `models check --model sface` | get / verify models |
| `spyderweb enrol photo.jpg --name "Name"` | enrol from one photo |
| `spyderweb scan clip.mp4 --subject SUB-0001` | search a recording (`--photo` for an ad-hoc search) |
| `spyderweb add-recording clip.mp4 --camera CAM-01` | register a recording for the UI |
| `spyderweb split` / `calibrate` | freeze the volunteer split / set τ |
| `spyderweb log` / `gc` | audit log / purge expired evidence and caches |
| `spydercam --source mac\|file.mp4\|rtsp://…` | terminal live watch |
| `make test` / `make lint` | 68 backend tests + frontend lint and types |

Prefix with `uv run`. Config: `configs/default.yaml`, overridden by `configs/local.yaml` or `--config`.

## Experiments

`uv run --group eval python eval/experiments/<script>`. Every CSV in `eval/results/` carries the date, git commit, command and config.

| Script | What it measures |
|---|---|
| `e1_baseline` … `e9_superres` | volunteer gallery: baseline, degradation sweep, K-view enrolment, quality gate, TinyFace, calibration, subgroups, throughput, super-resolution |
| `e10_survface` | QMUL-SurvFace open-set protocol, CMC, TPIR@FPIR, τ calibration (`--apply`) |
| `e11_lfw` | LFW 10-fold, clean vs degraded probe |
| `e12_survface_operating` | SurvFace under app conditions: watchlist size, track averaging, fusion |
| `e13_vector_search` | Flat vs HNSW vs IVF(-PQ): latency, recall@10, memory |
| `e14_scface` | SCface one mugshot vs surveillance cams, pipeline vs annotated landmarks |
| `e15_chokepoint` | ChokePoint real CCTV video: tracker, quality gate, open set, cross-portal τ |

Benchmarks are expected in `data/benchmarks/{lfw,scface,survface,tinyface,chokepoint}`. README charts: `uv run --group eval python documentation/figures/readme_charts.py`.

## Data and licences

`data/`, `models/`, videos and embeddings are never committed. No raw live video is stored, only alert evidence (best face + one frame) and an append-only audit log. Volunteer data is collected with consent and stays on the collecting machine.

InsightFace models are for non-commercial research use only. SFace is Apache-2.0 and AdaFace is MIT.

Samsung Innovation Campus AI capstone, Pulchowk Campus. Aman Dhaubanjar, Ankit Pokhrel, Ayush Kumar Jha.
