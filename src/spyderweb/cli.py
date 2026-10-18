"""Command line interface.

`spyderweb` is the main tool; `spydercam` is a shortcut for live watch.
"""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

import typer
import uvicorn
import yaml

from spyderweb import __version__
from spyderweb.config import load_settings

ConfigOption = Annotated[
    Path | None, typer.Option("--config", "-c", help="Extra YAML config to merge.")
]

app = typer.Typer(help="SPYDER — see, identify, investigate.", no_args_is_help=True)
live_app = typer.Typer(help="SPYDER live watch.", no_args_is_help=False)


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


@live_app.command()
def watch(
    source: Annotated[str, typer.Option(help="'mac' for the built-in camera or a video path.")],
) -> None:
    """Watch a live source for armed subjects. Implemented in milestone M2."""
    typer.echo(f"Live watch is not implemented yet (milestone M2). Source: {source}", err=True)
    raise typer.Exit(code=1)
