"""Figures for the SPYDER paper, sized for an IEEE two-column page (column = 3.5 in).

uv run --group eval python documentation/paper/make_figures.py
Charts are drawn from the committed result files in eval/results/; image figures use only
ChokePoint data (data/benchmarks/chokepoint) and SPYDER's own detector.
"""

from __future__ import annotations

import csv
from pathlib import Path

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "eval" / "results"
OUT = Path(__file__).resolve().parent / "figures"
CHOKEPOINT = ROOT / "data" / "benchmarks" / "chokepoint"
COLUMN = 3.5
MODELS = {
    "arcface_r50": ("ArcFace R50", "#2f5d9e", "o"),
    "sface": ("SFace", "#3a9a5b", "s"),
    "adaface_ir101": ("AdaFace IR-101", "#d0402b", "^"),
}

plt.rcParams.update(
    {
        "font.family": "serif",
        "font.serif": ["Times New Roman", "Times", "DejaVu Serif"],
        "mathtext.fontset": "stix",
        "font.size": 8,
        "axes.titlesize": 8,
        "axes.labelsize": 8,
        "legend.fontsize": 7,
        "xtick.labelsize": 7,
        "ytick.labelsize": 7,
        "axes.linewidth": 0.6,
        "lines.linewidth": 1.1,
        "lines.markersize": 3.5,
        "savefig.bbox": "tight",
        "savefig.pad_inches": 0.02,
        "pdf.fonttype": 42,
    }
)


def rows(name: str) -> list[dict]:
    with open(RESULTS / name) as f:
        return list(csv.DictReader(line for line in f if not line.startswith("#")))


def style(ax) -> None:
    ax.grid(axis="y", alpha=0.3, lw=0.4)
    ax.set_axisbelow(True)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)


# -- results charts ------------------------------------------------------------------------------
def scface() -> None:
    data = [r for r in rows("e14_scface.csv") if r["alignment"] == "pipeline"]
    groups = [
        ("distance 3 (1.0 m)", "visible", "1.0 m"),
        ("distance 2 (2.6 m)", "visible", "2.6 m"),
        ("distance 1 (4.2 m)", "visible", "4.2 m"),
        ("all distances", "visible", "All visible"),
        ("all distances", "infrared", "Infrared"),
    ]
    fig, ax = plt.subplots(figsize=(COLUMN, 1.75))
    width = 0.26
    for k, (model, (label, colour, _)) in enumerate(MODELS.items()):
        values = [
            100
            * float(
                next(
                    r["rank1"]
                    for r in data
                    if r["model"] == model and r["probes"] == p and r["cameras"] == cam
                )
            )
            for p, cam, _ in groups
        ]
        ax.bar(
            [i + (k - 1) * width for i in range(len(groups))],
            values,
            width,
            label=label,
            color=colour,
        )
    ax.set_xticks(range(len(groups)), [g[2] for g in groups])
    ax.set_ylim(40, 100)
    ax.set_ylabel("Rank-1 (%)")
    ax.legend(ncol=3, loc="lower left", frameon=False, bbox_to_anchor=(0, 1.0), borderaxespad=0.1)
    style(ax)
    fig.savefig(OUT / "scface.pdf")
    plt.close(fig)


def lfw() -> None:
    data = rows("e11_lfw.csv")
    fig, axes = plt.subplots(1, 2, figsize=(COLUMN, 1.6), sharey=True)
    for ax, (cond, xlabel, invert) in zip(
        axes,
        [
            ("interocular_px", "Probe interocular distance (px)", True),
            ("motion_blur", "Probe motion blur (px)", False),
        ],
        strict=True,
    ):
        for model, (label, colour, marker) in MODELS.items():
            pts = [r for r in data if r["model"] == model and r["condition"] in (cond, "clean")]
            clean = next(r for r in pts if r["condition"] == "clean")
            pts = sorted(
                (r for r in pts if r["condition"] == cond),
                key=lambda r: float(r["level"]),
                reverse=invert,
            )
            xs = [float(r["level"]) for r in pts]
            xs = ([42.7] + xs) if invert else ([0] + xs)  # clean probe: median IOD 42.7 px
            gen = [float(clean["genuine_mean"])] + [float(r["genuine_mean"]) for r in pts]
            imp = [float(clean["impostor_mean"])] + [float(r["impostor_mean"]) for r in pts]
            ax.plot(xs, gen, marker=marker, color=colour, label=label)
            ax.plot(xs, imp, marker=marker, color=colour, ls=":", mfc="white")
        ax.axhline(0.36, color="#555", lw=0.6, ls="--")
        ax.set_xlabel(xlabel)
        if invert:
            ax.invert_xaxis()
        style(ax)
    axes[0].text(42, 0.38, r"default $\tau$ = 0.36", fontsize=6.5, color="#555")
    axes[0].set_ylabel("Mean cosine similarity")
    axes[0].legend(
        ncol=3, loc="lower left", frameon=False, bbox_to_anchor=(0, 1.0), borderaxespad=0.1
    )
    fig.savefig(OUT / "lfw.pdf")
    plt.close(fig)


def chokepoint() -> None:
    data = [r for r in rows("e15_chokepoint.csv") if r["view"] == "all"]
    fig, (left, right) = plt.subplots(2, 1, figsize=(COLUMN, 3.1))
    units = [
        ("frame", "Every frame"),
        ("track-best", "IoU ≥ 0.3 (app)"),
        ("track-best iou0.1", "IoU ≥ 0.1"),
        ("oracle-best", "Ideal tracker"),
    ]
    width = 0.26
    for k, (model, (label, colour, _)) in enumerate(MODELS.items()):
        vals = [
            float(
                next(
                    r["tau036_alerts_per_mated_appearance"]
                    for r in data
                    if r["model"] == model and r["gate"] == "0.0" and r["mode"] == m
                )
            )
            for m, _ in units
        ]
        left.bar(
            [i + (k - 1) * width for i in range(len(units))], vals, width, color=colour, label=label
        )
    left.set_xticks(range(len(units)), [u[1] for u in units])
    left.set_ylabel("Alerts per walk-past")
    left.set_title("(a) Alerts per enrolled person walking past, by matching unit", loc="left")
    style(left)
    for model, (label, colour, marker) in MODELS.items():
        pts = sorted(
            (r for r in data if r["model"] == model and r["mode"] == "track-best"),
            key=lambda r: float(r["gate"]),
        )
        fpir = [100 * float(r["tau036_fpir"]) for r in pts]
        rank1 = [100 * float(r["rank1"]) for r in pts]
        right.plot(fpir, rank1, marker=marker, color=colour, label=label)
        if model == "arcface_r50":
            for r, x, y in zip(pts, fpir, rank1, strict=True):
                if r["gate"] in ("0.0", "0.3", "0.5"):
                    right.annotate(
                        f"g={float(r['gate']):g}",
                        (x, y),
                        xytext=(3, -1),
                        textcoords="offset points",
                        fontsize=6,
                    )
    right.set_xlabel(r"Strangers alerting at $\tau$ = 0.36 (%)")
    right.set_ylabel("Rank-1 (%)")
    right.set_title(
        "(b) Quality gate g: identification vs. false alarms (track best face)", loc="left"
    )
    style(right)
    left.set_ylim(0, 12.5)
    left.legend(ncol=3, loc="upper right", frameon=False)
    fig.tight_layout(h_pad=1.0)
    fig.savefig(OUT / "chokepoint.pdf")
    plt.close(fig)


def vector_search() -> None:
    data = rows("e13_vector_search.csv")
    series = [
        ("Flat", "Flat (exact)", "#2f5d9e", "o"),
        ("HNSW32 ef=128", "HNSW32, ef=128", "#3a9a5b", "s"),
        ("nprobe=64", "IVF, nprobe=64", "#d0402b", "^"),
    ]
    fig, ax = plt.subplots(figsize=(COLUMN, 1.7))
    for key, label, colour, marker in series:
        pts = [r for r in data if key in r["index"] and "PQ" not in r["index"]]
        recall = float(pts[-1]["recall_at_10"])
        ax.plot(
            [int(r["database"]) for r in pts],
            [float(r["query_ms_median"]) for r in pts],
            marker=marker,
            color=colour,
            label=f"{label} (R@10 {recall:.3f})",
        )
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xticks([10_000, 100_000, 241_453], ["10k", "100k", "241k"])
    ax.set_yticks([0.1, 0.3, 1, 3, 10], ["0.1", "0.3", "1", "3", "10"])
    ax.minorticks_off()
    ax.set_xlabel("Embeddings in the index")
    ax.set_ylabel("Median query time (ms)")
    ax.legend(frameon=False, loc="upper left")
    style(ax)
    fig.savefig(OUT / "vector_search.pdf")
    plt.close(fig)


# -- image figures (ChokePoint only) ------------------------------------------------------------
def framework() -> None:
    """The block diagram without the caption baked into the image (LaTeX adds its own)."""
    image = cv2.imread(str(ROOT / "documentation/figures/spyder_framework_paper.png"))
    cv2.imwrite(str(OUT / "framework.png"), image[: int(image.shape[0] * 0.885)])


def degradation_chain() -> None:
    import sys

    sys.path.insert(0, str(ROOT / "src"))
    from spyderweb.config import load_settings
    from spyderweb.evaluation.degradation import Degradation
    from spyderweb.perception.engine import FaceDetector

    detector = FaceDetector(load_settings())
    still = cv2.imread(str(CHOKEPOINT / "Neutral/ID0006.JPG"))
    face = max(detector.detect(still), key=lambda f: f.area)
    x1, y1, x2, y2 = face.bbox
    pad = int(0.35 * (x2 - x1))
    head = still[max(0, y1 - pad) : y2 + pad, max(0, x1 - pad) : x2 + pad]
    # bring the still to LFW's median probe resolution (IOD 42.7 px), as in experiment E11
    base = 42.7 / face.interocular_px
    head = cv2.resize(head, None, fx=base, fy=base, interpolation=cv2.INTER_AREA)
    iod = 42.7
    steps = [
        ("Clean", Degradation()),
        ("IOD 16 px", Degradation(scale=16 / iod)),
        ("IOD 8 px", Degradation(scale=8 / iod)),
        ("Blur 15 px", Degradation(motion_blur_px=15)),
        (r"Noise $\sigma$ 20", Degradation(noise_sigma=20)),
        ("JPEG q15", Degradation(jpeg_quality=15)),
        ("20% light", Degradation(gain=0.2)),
        (
            "CCTV-like",
            Degradation(scale=16 / iod, motion_blur_px=5, noise_sigma=5, jpeg_quality=50),
        ),
    ]
    fig, axes = plt.subplots(2, 4, figsize=(COLUMN, 2.0))
    for ax, (label, deg) in zip(axes.flat, steps, strict=True):
        out = deg.apply(head)
        out = cv2.resize(
            out, (head.shape[1] * 3, head.shape[0] * 3), interpolation=cv2.INTER_NEAREST
        )
        ax.imshow(cv2.cvtColor(out, cv2.COLOR_BGR2RGB))
        ax.set_title(label, fontsize=7, pad=2)
        ax.axis("off")
    fig.subplots_adjust(wspace=0.04, hspace=0.18)
    fig.savefig(OUT / "degradation.pdf", dpi=300)
    plt.close(fig)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    scface()
    lfw()
    chokepoint()
    vector_search()
    framework()
    degradation_chain()
    demo = cv2.imread(str(ROOT / "documentation/assets/detection-demo.jpg"))
    cv2.imwrite(
        str(OUT / "detection-demo.jpg"),
        demo[int(demo.shape[0] * 0.065) :],
        [cv2.IMWRITE_JPEG_QUALITY, 92],
    )  # drop the title baked into the README image
    (OUT / "chokepoint_samples.jpg").write_bytes(
        (ROOT / "documentation/figures/e15_samples.jpg").read_bytes()
    )
    print("figures written to", OUT)
