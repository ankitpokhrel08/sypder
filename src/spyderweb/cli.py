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


def _engine(settings: Settings):
    from spyderweb.models import ModelNotFoundError
    from spyderweb.perception.engine import FaceEngine

    try:
        with console.status("Loading face models…"):
            return FaceEngine(settings)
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
    settings = load_settings(config_path)
    uvicorn.run(
        "spyderweb.api.app:create_app",
        factory=True,
        host=settings.api.host,
        port=settings.api.port,
        reload=reload,
    )


# Models ---------------------------------------------------------------------


@models_app.command("download")
def models_download(config_path: ConfigOption = None) -> None:
    """Download the face models (about 190 MB) and verify their checksums."""
    from spyderweb.models import PACKS, download_pack, missing_files, verify_pack

    settings = load_settings(config_path)
    models_dir = settings.paths.resolve(settings.paths.models_dir)
    for pack in {p.name: p for p in PACKS.values()}.values():
        if not missing_files(models_dir, pack):
            verify_pack(models_dir, pack)
            console.print(f"[green]✓[/green] {pack.name} already present and verified")
            continue
        download_pack(models_dir, pack, log=console.print)


@models_app.command("check")
def models_check(config_path: ConfigOption = None) -> None:
    """Load the models and report which hardware accelerator is used."""
    settings = load_settings(config_path)
    engine = _engine(settings)
    console.print(f"[green]✓[/green] {settings.recognition.model} ready on {engine.providers[0]}")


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
    operator: OperatorOption = DEFAULT_OPERATOR,
    config_path: ConfigOption = None,
) -> None:
    """Add a subject to the watchlist from a reference photo."""
    from spyderweb.enrolment.template import NoFaceError, build_template
    from spyderweb.perception.engine import load_image
    from spyderweb.storage.db import store_reference_photos

    settings = load_settings(config_path)
    engine = _engine(settings)
    db = _database(settings)
    subject_id = db.next_subject_id()
    k = views or settings.recognition.enrolment_views

    try:
        template, quality = build_template(
            engine, [load_image(p) for p in photos], k, subject_id, settings.recognition.model
        )
    except (NoFaceError, ValueError) as error:
        console.print(f"[red]{error}[/red]")
        raise typer.Exit(code=1) from error

    tag_list = [t.strip() for t in tags.split(",") if t.strip()]
    subject = db.add_subject(template, name, operator, quality, alias, notes, tag_list)
    store_reference_photos(settings.paths.resolve(settings.paths.data_dir), subject.id, photos)
    db.log(
        operator,
        "Add subject",
        subject.id,
        f"Enrolled from {len(photos)} photo(s) · K={k} · quality {quality:.0%}",
    )
    console.print(f"[green]✓ SUBJECT ARMED[/green] {subject.id} · {subject.name}")
    console.print(f"Photo quality {quality:.0%} · K={k} augmented view(s)")


@app.command()
def subjects(config_path: ConfigOption = None) -> None:
    """List enrolled subjects."""
    settings = load_settings(config_path)
    table = Table("ID", "Name", "Alias", "Tags", "Photos", "K", "Quality", "Added")
    for s in _database(settings).list_subjects():
        table.add_row(
            s.id,
            s.name,
            s.alias,
            ", ".join(s.tags),
            str(s.template.n_photos),
            str(s.template.k_views),
            f"{s.quality:.0%}",
            s.created_at,
        )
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
    operator: OperatorOption = DEFAULT_OPERATOR,
    config_path: ConfigOption = None,
) -> None:
    """Search recorded videos for a subject. Results are leads that need human verification."""
    from spyderweb.enrolment.template import NoFaceError, build_template
    from spyderweb.perception.engine import load_image
    from spyderweb.retrieval.search import search_tracks

    if (subject is None) == (photo is None):
        console.print("[red]Give exactly one of --subject or --photo.[/red]")
        raise typer.Exit(code=2)

    settings = load_settings(config_path)
    engine = _engine(settings)
    db = _database(settings)

    if subject:
        record = db.get_subject(subject)
        if record is None:
            console.print(f"[red]No subject {subject}. See: spyderweb subjects[/red]")
            raise typer.Exit(code=1)
        template, label = record.template, f"{record.id} · {record.name}"
    else:
        try:
            template, _ = build_template(
                engine,
                [load_image(photo)],
                settings.recognition.enrolment_views,
                "quick-scan",
                settings.recognition.model,
            )
        except (NoFaceError, ValueError) as error:
            console.print(f"[red]{error}[/red]")
            raise typer.Exit(code=1) from error
        label = "(unsaved photo)"

    indexes = [_index_with_progress(engine, video, settings) for video in videos]
    tau = settings.matching.threshold if threshold is None else threshold
    result = search_tracks(
        indexes, template, tau, settings.matching.top_r, settings.matching.target_fpir
    )
    _print_result(result, label)

    outcome = (
        f"{len(result.candidates)} candidate(s) · best {result.best_score:.2f}"
        if result.candidates
        else f"No match · {result.faces_searched} faces · closest {result.best_score or 0:.2f}"
    )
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
    config_path: ConfigOption = None,
) -> None:
    """Watch a live source and raise CANDIDATE MATCH alerts for armed subjects. Ctrl+C stops."""
    from spyderweb.enrolment.template import NoFaceError, build_template
    from spyderweb.perception.engine import load_image
    from spyderweb.sources.live import open_source
    from spyderweb.watch.alerts import AlertEvent, LiveAlert
    from spyderweb.watch.runner import LiveWatch
    from spyderweb.watch.watchlist import Watchlist

    settings = load_settings(config_path)
    engine = _engine(settings)
    db = _database(settings)

    watchlist = Watchlist()
    for record in db.list_subjects():
        if not subject or record.id in subject:
            watchlist.arm(record.template)
    if photo:
        try:
            template, _ = build_template(
                engine,
                [load_image(photo)],
                settings.recognition.enrolment_views,
                "QUICK-SCAN",
                settings.recognition.model,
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

    def on_alert(event: AlertEvent, alert: LiveAlert) -> None:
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

    console.print(
        f"Watching [bold]{live.source_id}[/bold] for {len(watchlist)} subject(s) · "
        f"threshold {settings.matching.threshold:.2f} · Ctrl+C to stop"
    )
    runner = LiveWatch(engine, watchlist, db, settings, on_alert=on_alert)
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
