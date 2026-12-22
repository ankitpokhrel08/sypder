"""E15 — ChokePoint: one still photo vs real surveillance video (tracker and quality gate).

ChokePoint (Wong et al., CVPRW 2011): three AXIS cameras above two indoor/outdoor
portals film people walking through normally (800×600, 30 fps). Every frame has
ground-truth eye positions and identity. Each person is enrolled from ONE
high-resolution still (Still/Neutral/ID####.JPG), never from the video.

Stage `extract` runs SPYDER's own video path on every sequence: frames sampled at
scan.sample_fps → SCRFD → IoU tracker (scan.track_iou, track_max_gap_s) → quality
score → embeddings for every model. Each detection is matched to the ground truth
by eye position. One .npz per sequence.

Stage `analyse` scores, per model, quality gate and matching unit:
  frame       every face is its own candidate (no tracker)
  track-best  candidate = track, scored by its best face (what the app's search does)
  track-mean  candidate = track, scored by the mean of its face embeddings
Decision unit = appearance (one person walking through in one sequence):
  closed set  rank-1 of the best candidate, every subject enrolled
  open set    half the subjects enrolled, the rest are strangers (10 random splits);
              TPIR at appearance-level FPIR 1% / 5%, and alerts per appearance at a
              fixed τ (the app's provisional 0.36)
plus tracker purity / fragmentation and detection / gate pass rates.

Cross-portal threshold: τ is set on one portal's strangers and applied unchanged at the
other portal (filmed a month apart), giving false alarm and detection rates on data that
never touched τ.

Output: eval/results/e15_chokepoint.csv, e15_chokepoint_tracker.csv,
e15_chokepoint_detection.csv, e15_chokepoint_crossportal.csv
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path

import cv2
import numpy as np
from common import ALL_MODELS, Results, parser, setup

from spyderweb.perception.engine import FaceEngine
from spyderweb.tracking.tracker import IouTracker

NATIVE_FPS = 30.0
GATES = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]
# (name, tracker, scoring): "app" = the tracker as run in extraction (scan.track_iou),
# "iou0.1" = the same tracker re-run with a looser overlap, "oracle" = a perfect tracker
# (one track per ground-truth appearance), the upper bound for any tracker.
MODES = [
    ("frame", None, "best"),
    ("track-best", "app", "best"),
    ("track-mean", "app", "mean"),
    ("track-best iou0.1", "iou0.1", "best"),
    ("track-mean iou0.1", "iou0.1", "mean"),
    ("oracle-best", "oracle", "best"),
    ("oracle-mean", "oracle", "mean"),
]
TRACKERS = {"app": None, "iou0.1": 0.1}
FIXED_TAU = 0.36
SPLITS = 10
# Sequences the dataset authors list as having the most frontal view.
FRONTAL = {
    "P1E_S1_C1", "P1E_S2_C2", "P1E_S3_C3", "P1E_S4_C1", "P1L_S1_C1", "P1L_S2_C2",
    "P1L_S3_C3", "P1L_S4_C1", "P2E_S1_C3", "P2E_S2_C2", "P2E_S3_C1", "P2E_S4_C2",
    "P2L_S1_C1", "P2L_S2_C2", "P2L_S3_C3", "P2L_S4_C2",
}  # fmt: skip


# ---------------------------------------------------------------- ground truth


def read_groundtruth(path: Path) -> dict[int, list[tuple[str, np.ndarray]]]:
    """frame number -> [(person id, eye midpoint, interocular px)]."""
    frames: dict[int, list] = {}
    for frame in ET.parse(path).getroot().iter("frame"):
        people = []
        for person in frame.iter("person"):
            eyes = [person.find("leftEye"), person.find("rightEye")]
            if any(e is None for e in eyes):
                continue
            pts = np.array([[float(e.get("x")), float(e.get("y"))] for e in eyes])
            people.append((person.get("id"), pts.mean(0), float(np.linalg.norm(pts[0] - pts[1]))))
        frames[int(frame.get("number"))] = people
    return frames


def label_faces(faces, people) -> list[str | None]:
    """Give each detection the id of the ground-truth face whose eyes it covers."""
    labels: list[str | None] = [None] * len(faces)
    taken: set[int] = set()
    for pid, mid, iod in people:
        best, best_d = None, max(10.0, 0.75 * iod)
        for i, f in enumerate(faces):
            if i in taken:
                continue
            d = float(np.linalg.norm(f.landmarks[:2].mean(0) - mid))
            if d < best_d:
                best, best_d = i, d
        if best is not None:
            labels[best] = pid
            taken.add(best)
    return labels


# ---------------------------------------------------------------- stage 1: extract


def enrol_stills(engines: dict[str, FaceEngine], still_dir: Path, out: Path) -> None:
    rows: dict[str, list] = defaultdict(list)
    for photo in sorted(still_dir.glob("ID*.JPG")) + sorted(still_dir.glob("ID*.jpg")):
        pid = re.sub(r"\D", "", photo.stem)
        image = cv2.imread(str(photo))
        scale = 1600 / max(image.shape[:2])
        if scale < 1:  # 5 MB originals; the app also downsizes large photos
            image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        for name, engine in engines.items():
            face = engine.largest_face(image)
            if face is None:
                print(f"no face in still {photo.name} ({name})")
                continue
            rows[name].append((pid, face.embedding))
    np.savez(
        out / "stills.npz",
        **{f"{m}_ids": np.array([p for p, _ in r]) for m, r in rows.items()},
        **{f"{m}_emb": np.stack([e for _, e in r]) for m, r in rows.items()},
    )
    print(f"enrolled {len(rows[next(iter(rows))])} stills")


def extract_sequence(ctx, engines, seq_dir: Path, gt_path: Path, out: Path) -> None:
    name = seq_dir.name
    gt = read_groundtruth(gt_path)
    frames = sorted((int(p.stem), p) for p in seq_dir.glob("*.jpg"))
    step = max(1, round(NATIVE_FPS / ctx.settings.scan.sample_fps))
    tracker = IouTracker(ctx.settings.scan.track_iou, ctx.settings.scan.track_max_gap_s)
    cols = defaultdict(list)
    gt_faces, gt_people = 0, set()
    first = frames[0][0] if frames else 0
    for number, path in frames:
        if (number - first) % step:
            continue
        image = cv2.imread(str(path))
        faces = ctx.detector.detect(image)
        ids = tracker.update([f.bbox for f in faces], (number - first) / NATIVE_FPS)
        people = gt.get(number, [])
        gt_faces += len(people)
        gt_people.update(pid for pid, _, _ in people)
        labels = label_faces(faces, people)
        embedded = {m: e.embed_faces(faces, quality_gate=0.0) for m, e in engines.items()}
        for i, (face, tid, label) in enumerate(zip(faces, ids, labels, strict=True)):
            cols["frame"].append(number)
            cols["track"].append(tid)
            cols["label"].append(label or "")
            cols["quality"].append(face.quality)
            cols["det"].append(face.det_score)
            cols["iod"].append(face.interocular_px)
            cols["box"].append(np.asarray(face.bbox, np.float32))
            for m in engines:
                cols[f"emb_{m}"].append(embedded[m][i].embedding)
    arrays = {k: np.array(v) for k, v in cols.items() if not k.startswith("emb_")}
    for m in engines:
        dim = engines[m].recognizer.embed([np.zeros((112, 112, 3), np.uint8)]).shape[1]
        v = cols[f"emb_{m}"]
        arrays[f"emb_{m}"] = np.stack(v).astype(np.float16) if v else np.zeros((0, dim), np.float16)
    np.savez_compressed(out / f"{name}.npz", gt_faces=gt_faces,
                        gt_people=np.array(sorted(gt_people)), **arrays)  # fmt: skip
    labelled = int((arrays["label"] != "").sum()) if len(arrays.get("label", [])) else 0
    print(f"{name}: {len(frames)} frames, {len(cols['frame'])} faces, "
          f"{labelled}/{gt_faces} ground-truth faces found")  # fmt: skip


# ---------------------------------------------------------------- stage 2: analyse


def retrack(seq: dict, iou_threshold: float, max_gap_s: float) -> np.ndarray:
    """Re-run the IoU tracker offline on the saved boxes (same order as extraction)."""
    tracker = IouTracker(iou_threshold, max_gap_s)
    out = np.zeros(len(seq["frame"]), int)
    first = seq["frame"].min() if len(seq["frame"]) else 0
    for number in np.unique(seq["frame"]):
        idx = np.flatnonzero(seq["frame"] == number)
        boxes = [tuple(float(v) for v in seq["box"][i]) for i in idx]
        out[idx] = tracker.update(boxes, (number - first) / NATIVE_FPS)
    return out


def candidates(seq: dict, model: str, gate: float, mode: tuple):
    """Candidate units of one sequence: (label, embedding) after the gate."""
    _, tracker, scoring = mode
    keep = seq["quality"] >= gate
    emb = seq[f"emb_{model}"][keep].astype(np.float32)
    labels = seq["label"][keep]
    if tracker is None:
        return [(lab, e[None]) for lab, e in zip(labels, emb, strict=True) if lab]
    tracks = labels if tracker == "oracle" else seq[f"track_{tracker}"][keep]
    units = []
    for t in np.unique(tracks):
        idx = tracks == t
        named = [x for x in labels[idx] if x]
        if not named:
            continue  # track of unannotated faces only
        label = Counter(named).most_common(1)[0][0]
        e = emb[idx]
        if scoring == "mean":
            e = e.mean(0, keepdims=True)
            e /= np.linalg.norm(e)
        units.append((label, e))
    return units


def appearance_scores(seqs: dict, stills: tuple, model: str, gate: float, mode: tuple):
    """Per ground-truth appearance: (sequence, person) keys, unit × subject scores, truth."""
    ids, gal = stills
    # appearance -> list of per-unit score vectors (best face per unit against every subject)
    appearances: dict[tuple[str, str], list[np.ndarray]] = defaultdict(list)
    for name, seq in seqs.items():
        for label, e in candidates(seq, model, gate, mode):
            appearances[(name, label)].append((e @ gal.T).max(0))
    # every ground-truth appearance counts, even if no face of it was found or kept
    keys = sorted({(n, str(p)) for n, s in seqs.items() for p in s["gt_people"] if str(p) in ids})
    col = {p: i for i, p in enumerate(ids)}
    empty = np.zeros((0, len(ids)), np.float32)
    scores = [np.stack(appearances[a]) if a in appearances else empty for a in keys]
    truth = np.array([col[a[1]] for a in keys])
    return keys, scores, truth, col


def decisions(scores, truth, watch):
    """Best correct-match score of each mated appearance, best score of each stranger one."""
    wset = set(watch.tolist())
    mated, strangers = [], []
    for s, t in zip(scores, truth, strict=True):
        if not len(s):
            (mated if t in wset else strangers).append(-1.0)
            continue
        sub = s[:, watch]
        top, pred = sub.max(1), watch[sub.argmax(1)]
        if t in wset:
            correct = top[pred == t]
            mated.append(correct.max() if len(correct) else -1.0)
        else:
            strangers.append(top.max())
    return np.array(mated), np.array(strangers)


def tau_for(strangers: np.ndarray, fpir: float) -> float:
    """Smallest τ at which at most `fpir` of the stranger appearances raise an alert."""
    ranked = np.sort(strangers)[::-1]
    k = int(fpir * len(ranked))
    return ranked[k] + 1e-6 if k < len(ranked) else -1.0


def cross_portal(seqs: dict, stills: tuple, model: str, mode: tuple, target: float, rng) -> dict:
    """Calibrate τ on one portal's strangers, apply it unchanged at the other portal.

    Portal 1 and 2 were filmed a month apart at different doors, so this is the honest
    "calibrated at one site, deployed at another" estimate (no test data touches τ).
    """
    by_portal = {p: {n: s for n, s in seqs.items() if n.startswith(p)} for p in ("P1", "P2")}
    scored = {p: appearance_scores(sub, stills, model, 0.0, mode) for p, sub in by_portal.items()}
    subjects = np.unique(np.concatenate([scored[p][2] for p in scored]))
    rows = []
    for _ in range(SPLITS):
        watch = rng.choice(subjects, len(subjects) // 2, replace=False)
        for calib, test in (("P1", "P2"), ("P2", "P1")):
            _, c_scores, c_truth, _ = scored[calib]
            _, t_scores, t_truth, _ = scored[test]
            _, c_strangers = decisions(c_scores, c_truth, watch)
            tau = tau_for(c_strangers, target)
            mated, strangers = decisions(t_scores, t_truth, watch)
            rows.append((tau, len(c_strangers), (strangers >= tau).mean(), (mated >= tau).mean(),
                         tau_for(strangers, target)))  # fmt: skip
    tau, n, fpir, tpir, oracle = (np.array(c) for c in zip(*rows, strict=True))
    return {
        "target_fpir": target,
        "calibration_strangers_mean": int(n.mean()),
        "reliable": bool(n.mean() >= 10 / target),
        "tau_calibrated_mean": round(float(tau.mean()), 3),
        "tau_gap_to_test_optimum": round(float(np.abs(tau - oracle).mean()), 3),
        "test_fpir": round(float(fpir.mean()), 4),
        "test_tpir": round(float(tpir.mean()), 4),
    }


def evaluate(seqs: dict, stills: tuple, model: str, gate: float, mode: tuple, rng) -> dict:
    """Closed and open set results at the appearance level for one configuration."""
    keys, scores, truth, col = appearance_scores(seqs, stills, model, gate, mode)
    present = sorted({k[1] for k in keys})
    found = sum(len(s) > 0 for s in scores)

    # closed set: best unit's top subject
    rank1 = np.mean([len(s) > 0 and np.unravel_index(s.argmax(), s.shape)[1] == t
                     for s, t in zip(scores, truth, strict=True)])  # fmt: skip

    # open set: half enrolled, appearance-level decisions
    tpir = {0.01: [], 0.05: []}
    fixed = {"tpir": [], "fpir": [], "alerts": [], "wrong": []}
    present_idx = np.array([col[p] for p in present])
    for _ in range(SPLITS):
        watch = rng.choice(present_idx, len(present_idx) // 2, replace=False)
        wset = set(watch.tolist())
        mated_best, stranger_best, unit_scores = [], [], []
        for s, t in zip(scores, truth, strict=True):
            sub = s[:, watch]
            top = sub.max(1) if len(s) else np.zeros(0)
            pred = watch[sub.argmax(1)] if len(s) else np.zeros(0, int)
            if t in wset:
                correct = top[pred == t]
                mated_best.append(correct.max() if len(correct) else -1.0)
                unit_scores.append((True, top, pred == t))
            else:
                stranger_best.append(top.max() if len(top) else -1.0)
                unit_scores.append((False, top, None))
        mated_best, stranger_best = np.array(mated_best), np.sort(stranger_best)[::-1]
        for fpir in tpir:
            k = int(fpir * len(stranger_best))
            tau = stranger_best[k] + 1e-6 if k < len(stranger_best) else -1.0
            tpir[fpir].append(float((mated_best >= tau).mean()))
        hits = [u for u in unit_scores if u[0]]
        fixed["tpir"].append(float((mated_best >= FIXED_TAU).mean()))
        fixed["fpir"].append(float((stranger_best >= FIXED_TAU).mean()))
        fixed["alerts"].append(float(np.mean([(top >= FIXED_TAU).sum() for _, top, _ in hits])))
        fixed["wrong"].append(
            float(np.mean([((top >= FIXED_TAU) & ~ok).sum() for _, top, ok in hits]))
        )
    units = sum(len(s) for s in scores)
    return {
        "appearances": len(keys),
        "appearances_with_candidate": round(found / max(1, len(keys)), 4),
        "units": units,
        "units_per_appearance": round(units / max(1, len(keys)), 2),
        "rank1": round(float(rank1), 4),
        "tpir_at_fpir1": round(float(np.mean(tpir[0.01])), 4),
        "tpir_at_fpir5": round(float(np.mean(tpir[0.05])), 4),
        "tau036_tpir": round(float(np.mean(fixed["tpir"])), 4),
        "tau036_fpir": round(float(np.mean(fixed["fpir"])), 4),
        "tau036_alerts_per_mated_appearance": round(float(np.mean(fixed["alerts"])), 2),
        "tau036_wrong_alerts_per_mated_appearance": round(float(np.mean(fixed["wrong"])), 3),
    }


def tracker_quality(seqs: dict, key: str) -> dict:
    """How well a tracker groups faces: purity and fragments per appearance."""
    purity, fragments, mixed = [], [], 0
    tracks_total = 0
    for seq in seqs.values():
        per_label: dict[str, set] = defaultdict(set)
        for t in np.unique(seq[key]):
            named = [x for x in seq["label"][seq[key] == t] if x]
            if not named:
                continue
            tracks_total += 1
            counts = Counter(named)
            purity.append(counts.most_common(1)[0][1] / len(named))
            mixed += len(counts) > 1
            for lab in counts:
                per_label[lab].add(t)
        fragments += [len(v) for v in per_label.values()]
    return {
        "tracks": tracks_total,
        "track_purity": round(float(np.mean(purity)), 4),
        "tracks_with_two_people": mixed,
        "tracks_per_appearance_mean": round(float(np.mean(fragments)), 2),
        "tracks_per_appearance_median": float(np.median(fragments)),
        "appearances_in_one_track": round(float(np.mean(np.array(fragments) == 1)), 4),
    }


def main() -> None:
    p = parser(__doc__)
    p.add_argument("stage", choices=["extract", "analyse"])
    p.add_argument("--data", type=Path, default=Path("data/benchmarks/chokepoint"))
    p.add_argument("--features", type=Path, default=Path("data/cache/chokepoint"))
    p.add_argument("--sequence", type=Path, help="extract one sequence folder (default: all)")
    p.add_argument("--stills", action="store_true", help="enrol the stills (extract stage)")
    p.add_argument("--seed", type=int, default=0)
    ctx = setup(p, needs_split=False)
    data = ctx.settings.paths.resolve(ctx.args.data)
    feats = ctx.settings.paths.resolve(ctx.args.features)
    feats.mkdir(parents=True, exist_ok=True)

    if ctx.args.stage == "extract":
        engines = ctx.engines()
        if ctx.args.stills or not (feats / "stills.npz").exists():
            stills = [data / "Still" / "Neutral", data / "Neutral"]
            still_dir = next(d for d in stills if d.exists())
            enrol_stills(engines, still_dir, feats)
        folders = [ctx.args.sequence] if ctx.args.sequence else sorted(
            d for d in data.glob("P*_S*_C*") if d.is_dir())  # fmt: skip
        for folder in folders:
            gt = data / "groundtruth" / f"{folder.name}.xml"
            if gt.exists() and not (feats / f"{folder.name}.npz").exists():
                extract_sequence(ctx, engines, folder, gt, feats)
        return

    seqs = {f.stem: dict(np.load(f)) for f in sorted(feats.glob("P*.npz"))}
    st = np.load(feats / "stills.npz")
    print(f"{len(seqs)} sequences")

    det = Results(ctx, "e15_chokepoint_detection")
    gt_total = sum(int(s["gt_faces"]) for s in seqs.values())
    faces = np.concatenate([s["quality"] for s in seqs.values()])
    labelled = np.concatenate([s["quality"][s["label"] != ""] for s in seqs.values()])
    for g in GATES:
        det.add(gate=g, sampled_gt_faces=gt_total, detections=len(faces),
                gt_faces_detected=round(len(labelled) / gt_total, 4),
                detections_passing_gate=round(float((faces >= g).mean()), 4),
                gt_faces_passing_gate=round(float((labelled >= g).mean()), 4))  # fmt: skip
    det.save()

    scan = ctx.settings.scan
    for seq in seqs.values():
        seq["track_app"] = seq["track"]
        for name, thr in TRACKERS.items():
            if thr is not None:
                seq[f"track_{name}"] = retrack(seq, thr, scan.track_max_gap_s)
        # the offline re-run must reproduce the tracker as run during extraction
        assert (retrack(seq, scan.track_iou, scan.track_max_gap_s) == seq["track"]).all()
    tr = Results(ctx, "e15_chokepoint_tracker")
    for name, thr in TRACKERS.items():
        iou = scan.track_iou if thr is None else thr
        tr.add(tracker=f"IoU >= {iou:g}" + (" (app)" if thr is None else ""),
               sample_fps=scan.sample_fps, **tracker_quality(seqs, f"track_{name}"))  # fmt: skip
    tr.save()

    res = Results(ctx, "e15_chokepoint")
    models = [m for m in ctx.args.models if f"{m}_ids" in st]
    for model in models:
        stills = (list(st[f"{model}_ids"]), st[f"{model}_emb"].astype(np.float32))
        for view, subset in [
            ("all", seqs),
            ("frontal", {k: v for k, v in seqs.items() if k.split(".")[0] in FRONTAL}),
        ]:
            for gate in GATES if view == "all" else [0.0]:
                for mode in MODES:
                    row = evaluate(
                        subset, stills, model, gate, mode, np.random.default_rng(ctx.args.seed)
                    )
                    res.add(model=model, view=view, gate=gate, mode=mode[0], **row)
    res.save()

    cross = Results(ctx, "e15_chokepoint_crossportal")
    for model in models:
        stills = (list(st[f"{model}_ids"]), st[f"{model}_emb"].astype(np.float32))
        for mode in [m for m in MODES if m[0] in ("track-best", "track-mean iou0.1")]:
            for target in (0.01, 0.05):
                row = cross_portal(seqs, stills, model, mode, target,
                                   np.random.default_rng(ctx.args.seed))  # fmt: skip
                cross.add(model=model, mode=mode[0], **row)
    cross.save()


if __name__ == "__main__":
    main()


__all__ = ["ALL_MODELS"]
