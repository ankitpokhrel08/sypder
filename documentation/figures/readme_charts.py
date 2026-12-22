"""README charts in one style (same colours as lfw_bars.png and the E15 charts).

uv run --group eval python documentation/figures/readme_charts.py
Reads eval/results/e14_scface.csv and e13_vector_search.csv; writes
documentation/figures/scface_rank1.png and vector_search.png, and a small logo banner.
"""

from __future__ import annotations

import csv
from pathlib import Path

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "documentation" / "figures"
MODELS = {"arcface_r50": ("ArcFace R50", "#2f5d9e"), "sface": ("SFace", "#3a9a5b"),
          "adaface_ir101": ("AdaFace IR-101", "#d0402b")}  # fmt: skip
plt.rcParams.update({"font.size": 11, "axes.titlesize": 13, "figure.dpi": 200})


def rows(name: str) -> list[dict]:
    with open(ROOT / "eval" / "results" / name) as f:
        return list(csv.DictReader(line for line in f if not line.startswith("#")))


def scface() -> None:
    data = [r for r in rows("e14_scface.csv") if r["alignment"] == "pipeline"]
    groups = [("distance 1 (4.2 m)", "visible", "4.2 m\n(~12 px IOD)"),
              ("distance 2 (2.6 m)", "visible", "2.6 m"),
              ("distance 3 (1.0 m)", "visible", "1.0 m"),
              ("all distances", "infrared", "Infrared\n(night)")]  # fmt: skip
    fig, ax = plt.subplots(figsize=(8, 3.6))
    width = 0.26
    for k, (model, (label, colour)) in enumerate(MODELS.items()):
        values = [100 * float(next(r["rank1"] for r in data if r["model"] == model
                                   and r["probes"] == p and r["cameras"] == cam))
                  for p, cam, _ in groups]  # fmt: skip
        xs = [i + (k - 1) * width for i in range(len(groups))]
        bars = ax.bar(xs, values, width, label=label, color=colour)
        ax.bar_label(bars, [f"{v:.1f}" if v < 99.95 else "100" for v in values],
                     fontsize=7.5, padding=2)  # fmt: skip
    ax.set_xticks(range(len(groups)), [g[2] for g in groups])
    ax.set_ylim(0, 122)
    ax.set_yticks(range(0, 101, 20))
    ax.set_ylabel("rank-1 identification (%)")
    ax.set_title("SCface: one mugshot vs real surveillance cameras")
    ax.grid(axis="y", alpha=0.3)
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", ncol=3, fontsize=9, frameon=False)
    fig.tight_layout()
    fig.savefig(OUT / "scface_rank1.png")
    plt.close(fig)


def vector_search() -> None:
    data = rows("e13_vector_search.csv")
    series = [("Flat", "Flat (exact, default)", "#2f5d9e"),
              ("HNSW32 ef=128", "HNSW32, ef 128", "#3a9a5b"),
              ("nprobe=64", "IVF, nprobe 64", "#d0402b")]  # fmt: skip
    fig, ax = plt.subplots(figsize=(8, 3.6))
    for (key, label, colour), dy in zip(series, (-3, -12, 4), strict=True):
        pts = [r for r in data if key in r["index"] and "PQ" not in r["index"]]
        xs = [int(r["database"]) for r in pts]
        ys = [float(r["query_ms_median"]) for r in pts]
        recall = float(pts[-1]["recall_at_10"])
        ax.plot(xs, ys, "o-", color=colour, label=f"{label} · recall@10 {recall:.3f}")
        ax.annotate(f"{ys[-1]:.2f} ms", (xs[-1], ys[-1]), textcoords="offset points",
                    xytext=(7, dy), fontsize=9, color=colour)  # fmt: skip
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlim(7_000, 500_000)
    ax.set_xticks([10_000, 100_000, 241_453], ["10k", "100k", "241k"])
    ax.set_yticks([0.1, 0.3, 1, 3, 10], ["0.1", "0.3", "1", "3", "10"])
    ax.minorticks_off()
    ax.set_xticks([10_000, 100_000, 241_453], ["10k", "100k", "241k"])
    ax.set_xlabel("face embeddings in the index (512-d)")
    ax.set_ylabel("median query time (ms, one core)")
    ax.set_title("Vector search: one query against up to 241,453 real face embeddings")
    ax.grid(alpha=0.3, which="both")
    ax.legend(fontsize=9, loc="upper left")
    fig.tight_layout()
    fig.savefig(OUT / "vector_search.png")
    plt.close(fig)


def logo_banner() -> None:
    logo = cv2.imread(str(ROOT / "documentation" / "assets" / "spyder-logo.png"))
    crop = logo[170:1010, 150:1104]  # spider, wordmark and tagline
    small = cv2.resize(crop, (480, round(480 * crop.shape[0] / crop.shape[1])),
                       interpolation=cv2.INTER_AREA)  # fmt: skip
    cv2.imwrite(str(ROOT / "documentation" / "assets" / "spyder-logo-banner.png"), small)


if __name__ == "__main__":
    scface()
    vector_search()
    logo_banner()
