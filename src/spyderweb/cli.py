"""Command line interface.

`spyderweb` is the main tool; `spydercam` is a shortcut for live watch.
"""

from __future__ import annotations

import contextlib
import getpass
from pathlib import Path
from typing import Annotated

import typer
import uvicorn
import yaml
from rich.console import Console
from rich.progress import Progress
from rich.table import Table

from spyderweb import __version__
from spyderweb.config import Settings, load_settings
from spyderweb.types import SearchResult

ConfigOption = Annotated[
    Path | None, typer.Option("--config", "-c", help="Extra YAML config to merge.")
]
ModelOption = Annotated[
    str | None,
    typer.Option("--model", help="Recognition model (arcface_r50 | sface | adaface_ir101)."),
]
OperatorOption = Annotated[
    str, typer.Option("--operator", help="Operator ID written to the activity log.")
]
DEFAULT_OPERATOR = f"op.{getpass.getuser()}"

app = typer.Typer(help="SPYDER — see, identify, investigate.", no_args_is_help=True)
models_app = typer.Typer(help="Download and verify pretrained models.", no_args_is_help=True)
app.add_typer(models_app, name="models")
live_app = typer.Typer(help="SPYDER live watch.", no_args_is_help=False)

console = Console()


def _database(settings: Settings):
    from spyderweb.storage.db import Database

    return Database(settings.paths.resolve(settings.paths.database))


def _engine(settings: Settings, model: str | None = None):
    from spyderweb.models import ModelNotFoundError
    from spyderweb.perception.engine import FaceEngine

    try:
        with console.status("Loading face models…"):
            return FaceEngine(settings, model=model)
    except ModelNotFoundError as error:
        console.print(f"[red]{error}[/red]")
        raise typer.Exit(code=1) from error


@app.command()
def version() -> None:
    """Print the installed version."""
    typer.echo(__version__)


@app.command()
def config(config_path: ConfigOption = None) -> None:
    """Print the effective configuration."""
    settings = load_settings(config_path)
    typer.echo(yaml.safe_dump(settings.model_dump(mode="json"), sort_keys=False))


@app.command()
def serve(
    config_path: ConfigOption = None,
    reload: Annotated[bool, typer.Option(help="Auto-reload on code changes.")] = False,
) -> None:
    """Run the API server."""
    import os

    from spyderweb.config import CONFIG_ENV

    settings = load_settings(config_path)
    if config_path is not None:  # the app is built in uvicorn's process; pass the file along
        os.environ[CONFIG_ENV] = str(config_path.resolve())
    uvicorn.run(
        "spyderweb.api.app:create_app",
        factory=True,
        host=settings.api.host,
        port=settings.api.port,
        reload=reload,
        # Live video and event streams never finish on their own; don't wait for them forever.
        timeout_graceful_shutdown=3,
    )


# Models ---------------------------------------------------------------------


@models_app.command("download")
def models_download(config_path: ConfigOption = None) -> None:
    """Download the detector and recognizers (~230 MB) and verify their checksums."""
    from spyderweb.models import DETECTOR, RECOGNIZERS, download

    settings = load_settings(config_path)
    models_dir = settings.paths.resolve(settings.paths.models_dir)
    download(models_dir, [DETECTOR, *RECOGNIZERS.values()], log=console.print)


@models_app.command("check")
def models_check(model: ModelOption = None, config_path: ConfigOption = None) -> None:
    """Load a model and report which hardware accelerator is used."""
    settings = load_settings(config_path)
    engine = _engine(settings, model)
    console.print(
        f"[green]✓[/green] {engine.model_name} ({engine.dim}-d) on {engine.recognizer.backend} · "
        f"detector on {engine.detector.providers[0]}"
    )


# Enrolment ------------------------------------------------------------------


@app.command()
def enrol(
    photos: Annotated[
        list[Path], typer.Argument(help="One reference photo (more is experimental).")
    ],
    name: Annotated[str, typer.Option(help="Subject name.")],
    alias: Annotated[str, typer.Option(help="Optional alias.")] = "",
    notes: Annotated[str, typer.Option(help="Consent status or context.")] = "",
    tags: Annotated[str, typer.Option(help="Comma separated tags.")] = "",
    views: Annotated[
        int | None, typer.Option(help="Augmented views K (default from config).")
    ] = None,
    model: ModelOption = None,
    operator: OperatorOption = DEFAULT_OPERATOR,
    config_path: ConfigOption = None,
) -> None:
    """Add a subject to the watchlist from a reference photo."""
    from spyderweb.enrolment.service import enrol_subject
    from spyderweb.enrolment.template import NoFaceError

    settings = load_settings(config_path)
    engine = _engine(settings, model)
    tag_list = [t.strip() for t in tags.split(",") if t.strip()]
    try:
        subject, template = enrol_subject(
            engine, _database(settings), settings, photos, name, operator,
            alias, notes, tag_list, views,
        )  # fmt: skip
    except (NoFaceError, ValueError) as error:
        console.print(f"[red]{error}[/red]")
        raise typer.Exit(code=1) from error

    console.print(f"[green]✓ SUBJECT ARMED[/green] {subject.id} · {subject.name}")
    console.print(f"Photo quality {subject.quality:.0%} · K={template.k_views} augmented view(s)")


@app.command()
def subjects(config_path: ConfigOption = None) -> None:
    """List enrolled subjects."""
    settings = load_settings(config_path)
    table = Table("ID", "Name", "Alias", "Tags", "Photos", "Quality", "Added by", "Added")
    for s in _database(settings).list_subjects():
        table.add_row(
            s.id, s.name, s.alias, ", ".join(s.tags), str(len(s.photos)),
            f"{s.quality:.0%}", s.created_by, s.created_at,
        )  # fmt: skip
    console.print(table)


@app.command("add-recording")
def add_recording(
    video: Annotated[Path, typer.Argument(help="Recorded video file.")],
    name: Annotated[
        str | None, typer.Option(help="Display name, e.g. 'Corridor · 18 Oct'.")
    ] = None,
    camera: Annotated[str, typer.Option(help="Camera label, e.g. CAM-01.")] = "",
    config_path: ConfigOption = None,
) -> None:
    """Register a recorded video so it appears in the UI's saved recordings."""
    from spyderweb.sources.video import video_info

    settings = load_settings(config_path)
    info = video_info(video)
    recording = _database(settings).add_recording(
        video.resolve(), name or video.stem, camera, info.duration_s
    )
    console.print(f"[green]✓[/green] {recording.id} · {recording.name} · {info.duration_s:.0f}s")


@app.command()
def recordings(config_path: ConfigOption = None) -> None:
    """List registered recordings."""
    settings = load_settings(config_path)
    table = Table("ID", "Name", "Camera", "Duration", "Path")
    for r in _database(settings).list_recordings():
        table.add_row(r.id, r.name, r.camera, f"{r.duration_s:.0f}s", r.path)
    console.print(table)


# Indexing and search --------------------------------------------------------


def _index_with_progress(engine, video: Path, settings: Settings):
    from spyderweb.retrieval.indexing import load_or_index

    with Progress(console=console, transient=True) as progress:
        task = progress.add_task(f"Indexing {video.name}", total=1.0)
        index, stats = load_or_index(
            engine, video, settings, progress=lambda f: progress.update(task, completed=f)
        )
    source = "cache" if stats.from_cache else f"{stats.frames} frames in {stats.seconds:.1f}s"
    console.print(
        f"{video.name}: {len(index)} faces indexed · {stats.faces_rejected} too unclear · "
        f"{stats.tracks} tracks · {source}"
    )
    return index


@app.command("index")
def index_command(
    videos: Annotated[list[Path], typer.Argument(help="Recorded video file(s).")],
    config_path: ConfigOption = None,
) -> None:
    """Index recorded videos so later searches are instant."""
    settings = load_settings(config_path)
    engine = _engine(settings)
    for video in videos:
        _index_with_progress(engine, video, settings)


@app.command()
def scan(
    videos: Annotated[list[Path], typer.Argument(help="Recorded video file(s) to search.")],
    subject: Annotated[str | None, typer.Option(help="Enrolled subject ID, e.g. SUB-0001.")] = None,
    photo: Annotated[
        Path | None, typer.Option(help="Search with a photo without saving it.")
    ] = None,
    threshold: Annotated[float | None, typer.Option(help="Override the match threshold.")] = None,
    model: ModelOption = None,
    operator: OperatorOption = DEFAULT_OPERATOR,
    config_path: ConfigOption = None,
) -> None:
    """Search recorded videos for a subject. Results are leads that need human verification."""
    from spyderweb.enrolment.service import template_for
    from spyderweb.enrolment.template import NoFaceError, build_template
    from spyderweb.perception.engine import load_image
    from spyderweb.retrieval.search import outcome_summary, search_tracks
    from spyderweb.retrieval.threshold import threshold_for

    if (subject is None) == (photo is None):
        console.print("[red]Give exactly one of --subject or --photo.[/red]")
        raise typer.Exit(code=2)

    settings = load_settings(config_path)
    engine = _engine(settings, model)
    db = _database(settings)

    if subject:
        record = db.get_subject(subject)
        if record is None:
            console.print(f"[red]No subject {subject}. See: spyderweb subjects[/red]")
            raise typer.Exit(code=1)
        template = template_for(record, engine, db, settings)
        label = f"{record.id} · {record.name}"
    else:
        try:
            template, _ = build_template(
                engine,
                [load_image(photo)],
                settings.recognition.enrolment_views,
                "quick-scan",
                engine.model_name,
            )
        except (NoFaceError, ValueError) as error:
            console.print(f"[red]{error}[/red]")
            raise typer.Exit(code=1) from error
        label = "(unsaved photo)"

    indexes = [_index_with_progress(engine, video, settings) for video in videos]
    tau = threshold_for(settings, engine.model_name).value if threshold is None else threshold
    result = search_tracks(
        indexes, template, tau, settings.matching.top_r, settings.matching.target_fpir
    )
    _print_result(result, label)

    outcome = outcome_summary(result)
    db.log(
        operator,
        "Search",
        subject or "(unsaved photo)",
        f"{', '.join(v.name for v in videos)} · {outcome}",
    )


def _print_result(result: SearchResult, label: str) -> None:
    closest = f"{result.best_score:.2f}" if result.best_score is not None else "—"
    if not result.candidates:
        console.print(f"\n[bold]NO MATCH FOUND[/bold] for {label}")
        console.print(
            f"{result.faces_searched} faces checked · closest {closest} · "
            f"threshold {result.threshold:.2f}"
        )
        return

    count = len(result.candidates)
    console.print(
        f"\n[bold yellow]⚠ {count} CANDIDATE SIGHTING(S) — UNVERIFIED[/bold yellow] "
        f"for {label} · threshold {result.threshold:.2f}"
    )
    table = Table("Rank", "Similarity", "Video", "Time", "Track", "Quality")
    for c in result.candidates:
        minutes, seconds = divmod(c.best_timestamp_s, 60)
        table.add_row(
            str(c.rank),
            f"{c.score:.2f}",
            c.source_id,
            f"{int(minutes):02d}:{seconds:04.1f}",
            f"#{c.track_id}",
            f"{c.quality:.0%}",
        )
    console.print(table)
    console.print(
        "[dim]Investigative leads only. Every candidate requires human verification.[/dim]"
    )


@app.command("log")
def log_command(config_path: ConfigOption = None) -> None:
    """Show the activity log (read-only)."""
    settings = load_settings(config_path)
    table = Table("Time", "Operator", "Action", "Subject", "Outcome")
    for e in _database(settings).audit_log():
        table.add_row(e.time, e.operator, e.action, e.subject, e.outcome)
    console.print(table)


@app.command()
def gc(config_path: ConfigOption = None) -> None:
    """Delete expired alert evidence and old video index caches."""
    from spyderweb.storage.gc import run_gc

    settings = load_settings(config_path)
    paths = settings.paths
    report = run_gc(
        _database(settings),
        paths.resolve(paths.data_dir),
        paths.resolve(paths.index_cache_dir),
        settings.storage,
    )
    console.print(f"Removed {report.count} item(s).")
    for path in report.removed:
        console.print(f"  [dim]{path}[/dim]")


# Evaluation -----------------------------------------------------------------


@app.command()
def split(
    validation: Annotated[float, typer.Option(help="Fraction of volunteers for validation.")] = 0.3,
    withheld: Annotated[float, typer.Option(help="Fraction withheld as non-mated probes.")] = 0.3,
    seed: Annotated[int, typer.Option(help="Random seed.")] = 0,
    config_path: ConfigOption = None,
) -> None:
    """Create the frozen validation/test split of the volunteer gallery (once)."""
    from spyderweb.evaluation.gallery import load_gallery, make_split, save_split

    settings = load_settings(config_path)
    paths = settings.paths
    volunteers = load_gallery(paths.resolve(paths.gallery_dir))
    if len(volunteers) < 4:
        console.print(f"[red]Need at least 4 volunteers in {paths.gallery_dir}.[/red]")
        raise typer.Exit(code=1)
    result = make_split([v.identity for v in volunteers], validation, withheld, seed)
    try:
        save_split(paths.resolve(paths.split_file), result)
    except FileExistsError as error:
        console.print(f"[red]{error}[/red]")
        raise typer.Exit(code=1) from error
    for name in ("validation", "test"):
        part = result.part(name)
        console.print(f"{name}: {len(part.gallery)} in gallery · {len(part.withheld)} withheld")


@app.command()
def calibrate(
    fpir: Annotated[
        list[float] | None, typer.Option(help="Target FPIR(s). Default: 0.001, 0.01, 0.05.")
    ] = None,
    model: ModelOption = None,
    allow_unreliable: Annotated[
        bool, typer.Option(help="Save thresholds even with too few non-mated searches.")
    ] = False,
    config_path: ConfigOption = None,
) -> None:
    """Set match thresholds from non-mated searches on the validation split (WORKFLOW §7.3)."""
    from spyderweb.evaluation.gallery import load_distractors, load_gallery, load_split
    from spyderweb.evaluation.metrics import fnir
    from spyderweb.evaluation.protocol import build_gallery, probes_for, run_protocol
    from spyderweb.retrieval.threshold import calibrate as compute
    from spyderweb.retrieval.threshold import min_searches_for, save_calibration

    settings = load_settings(config_path)
    paths = settings.paths
    split_path = paths.resolve(paths.split_file)
    if not split_path.exists():
        console.print("[red]No split yet. Run: uv run spyderweb split[/red]")
        raise typer.Exit(code=1)

    engine = _engine(settings, model)
    volunteers = load_gallery(paths.resolve(paths.gallery_dir))
    part = load_split(split_path).validation
    probes = probes_for(
        volunteers, load_split(split_path), "validation",
        load_distractors(paths.resolve(paths.distractors_dir)),
    )  # fmt: skip
    with console.status("Indexing validation clips…"):
        gallery = build_gallery(engine, volunteers, part.gallery, settings)
    with console.status(f"Searching {len(probes)} probes…"):
        run = run_protocol(engine, probes, gallery, settings.recognition.enrolment_views)

    non_mated = [
        o.best_score if o.best_score is not None else -1.0 for o in run.outcomes if not o.mated
    ]
    if not non_mated:
        console.print("[red]No non-mated searches: add withheld volunteers or distractors.[/red]")
        raise typer.Exit(code=1)

    table = Table("Target FPIR", "Threshold", "Non-mated searches", "Status", "FNIR (val)")
    for target in fpir or [0.001, 0.01, 0.05]:
        result = compute(non_mated, target, engine.model_name, settings.recognition.quality_gate)
        if result.reliable or allow_unreliable:
            save_calibration(paths.resolve(paths.calibration_file), result)
            status = "saved" if result.reliable else "[yellow]saved, unreliable[/yellow]"
        else:
            status = f"[yellow]not saved: need ≥ {min_searches_for(target)} searches[/yellow]"
        table.add_row(
            f"{target:g}", f"{result.threshold:.3f}", str(result.non_mated_searches), status,
            f"{fnir(run.outcomes, result.threshold):.1%}",
        )  # fmt: skip
    console.print(table)
    if run.skipped_probes:
        console.print(
            f"[dim]{len(run.skipped_probes)} probe photo(s) had no detectable face.[/dim]"
        )
    console.print(f"Thresholds file: {paths.calibration_file}")


# Live -----------------------------------------------------------------------


@live_app.command()
def watch(
    source: Annotated[
        str, typer.Option(help="'mac' (built-in camera), a camera index, a stream URL or a video.")
    ],
    subject: Annotated[
        list[str] | None, typer.Option(help="Subject ID to watch for (repeatable). Default: all.")
    ] = None,
    photo: Annotated[Path | None, typer.Option(help="Also watch for this unsaved photo.")] = None,
    fast: Annotated[bool, typer.Option(help="Replay videos as fast as possible.")] = False,
    model: ModelOption = None,
    config_path: ConfigOption = None,
) -> None:
    """Watch a live source and raise CANDIDATE MATCH alerts for armed subjects. Ctrl+C stops."""
    from spyderweb.enrolment.service import template_for
    from spyderweb.enrolment.template import NoFaceError, build_template
    from spyderweb.perception.engine import load_image
    from spyderweb.sources.live import open_source
    from spyderweb.watch.alerts import AlertEvent, LiveAlert
    from spyderweb.watch.runner import LiveWatch
    from spyderweb.watch.watchlist import Watchlist

    settings = load_settings(config_path)
    engine = _engine(settings, model)
    db = _database(settings)

    watchlist = Watchlist()
    for record in db.list_subjects():
        if not subject or record.id in subject:
            watchlist.arm(template_for(record, engine, db, settings))
    if photo:
        try:
            template, _ = build_template(
                engine,
                [load_image(photo)],
                settings.recognition.enrolment_views,
                "QUICK-SCAN",
                engine.model_name,
            )
        except (NoFaceError, ValueError) as error:
            console.print(f"[red]{error}[/red]")
            raise typer.Exit(code=1) from error
        watchlist.arm(template)
        db.log(DEFAULT_OPERATOR, "Quick scan", "(unsaved photo)", f"Live watch armed · {source}")
    if not len(watchlist):
        console.print("[red]Nothing to watch for. Enrol a subject or pass --photo.[/red]")
        raise typer.Exit(code=1)

    names = {s.id: s.name for s in db.list_subjects()} | {"QUICK-SCAN": "(unsaved photo)"}

    def on_alert(event: AlertEvent, alert: LiveAlert, *_: object) -> None:
        who = f"{alert.subject_id} · {names.get(alert.subject_id, '')}"
        if event is AlertEvent.RAISED:
            console.print(
                f"[bold yellow]⚠ CANDIDATE MATCH — UNVERIFIED[/bold yellow] {alert.alert_id} · "
                f"{who} · {alert.source_id} · similarity {alert.best_score:.2f}"
            )
        else:
            console.print(
                f"[dim]  ↻ {alert.alert_id} clearer face · similarity {alert.best_score:.2f} · "
                f"quality {alert.best_quality:.0%}[/dim]"
            )

    try:
        live = open_source(source, settings.live.sample_fps, realtime=not fast)
    except ValueError as error:
        console.print(f"[red]{error}[/red]")
        raise typer.Exit(code=1) from error

    runner = LiveWatch(engine, watchlist, db, settings, on_alert=on_alert)
    console.print(
        f"Watching [bold]{live.source_id}[/bold] for {len(watchlist)} subject(s) · "
        f"{engine.model_name} · threshold {runner.threshold:.2f} · Ctrl+C to stop"
    )
    with contextlib.suppress(KeyboardInterrupt):
        runner.run(live)
    s = runner.stats
    console.print(
        f"\nStopped. {s.frames} frames · {s.faces} faces · {s.faces_rejected} too unclear · "
        f"{s.alerts_raised} alert(s) raised"
    )
    console.print(
        "[dim]Investigative leads only. Every candidate requires human verification.[/dim]"
    )
