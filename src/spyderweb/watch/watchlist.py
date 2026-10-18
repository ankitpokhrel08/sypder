"""Armed templates for live matching. A small matrix product, no index needed."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from spyderweb.types import Template


@dataclass(frozen=True)
class WatchMatch:
    template_id: str
    score: float


class Watchlist:
    def __init__(self, templates: list[Template] | None = None):
        self._ids: list[str] = []
        self._matrix = np.zeros((0, 512), dtype=np.float32)
        for template in templates or []:
            self.arm(template)

    def __len__(self) -> int:
        return len(self._ids)

    @property
    def armed_ids(self) -> list[str]:
        return list(self._ids)

    def arm(self, template: Template) -> None:
        """Start watching for a template (re-arming replaces the old vector)."""
        self.disarm(template.template_id)
        self._ids.append(template.template_id)
        self._matrix = np.vstack([self._matrix, template.vector.reshape(1, -1)])

    def disarm(self, template_id: str) -> None:
        if template_id in self._ids:
            i = self._ids.index(template_id)
            self._ids.pop(i)
            self._matrix = np.delete(self._matrix, i, axis=0)

    def best_match(self, embedding: np.ndarray) -> WatchMatch | None:
        """The closest armed template, whatever its score; None if nothing is armed."""
        if not self._ids:
            return None
        scores = self._matrix @ embedding.astype(np.float32)
        i = int(np.argmax(scores))
        return WatchMatch(self._ids[i], float(scores[i]))
