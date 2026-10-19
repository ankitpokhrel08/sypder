"""Alert policy (WORKFLOW D19).

- One alert per person appearance: keyed by (source, track, subject).
- The alert is updated in place when a clearer / more similar face arrives.
- Cooldown: if the same subject reappears on the same source within the
  cooldown (e.g. the track fragmented), the recent alert is updated instead of
  raising a new one.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum


class AlertEvent(StrEnum):
    RAISED = "raised"
    UPDATED = "updated"


@dataclass
class LiveAlert:
    alert_id: str
    subject_id: str
    source_id: str
    raised_at: str
    first_seen_s: float
    last_seen_s: float
    best_score: float
    best_quality: float
    best_frame_index: int
    frames_seen: int = 1
    track_ids: set[int] = field(default_factory=set)
    status: str = "unverified"

    @property
    def in_view_s(self) -> float:
        return self.last_seen_s - self.first_seen_s


# Minimum improvement before the best face is replaced, so frame-to-frame jitter
# does not keep rewriting the evidence.
SCORE_STEP = 0.02
QUALITY_STEP = 0.05


def _better(score: float, quality: float, alert: LiveAlert) -> bool:
    """Clearly higher similarity, or a clearly better face at about the same similarity."""
    if score >= alert.best_score + SCORE_STEP:
        return True
    return score >= alert.best_score - SCORE_STEP and quality >= alert.best_quality + QUALITY_STEP


class AlertManager:
    def __init__(
        self,
        cooldown_s: float,
        first_alert_number: int = 1,
        next_number: Callable[[], int] | None = None,
    ):
        """`next_number` lets several sources share one alert-number sequence."""
        self.cooldown_s = cooldown_s
        self._counter = first_alert_number
        self._next_number_fn = next_number
        self._by_track: dict[tuple[str, int, str], LiveAlert] = {}
        self._latest: dict[tuple[str, str], LiveAlert] = {}  # (subject, source) -> newest alert

    def observe(
        self,
        subject_id: str,
        source_id: str,
        track_id: int,
        timestamp_s: float,
        score: float,
        quality: float,
        frame_index: int,
    ) -> tuple[AlertEvent | None, LiveAlert]:
        """Record an above-threshold sighting.

        Returns (RAISED, alert) for a new alert, (UPDATED, alert) when the best face
        improved, or (None, alert) when nothing visible changed.
        """
        alert = self._by_track.get((source_id, track_id, subject_id))
        if alert is None:
            recent = self._latest.get((subject_id, source_id))
            if recent and timestamp_s - recent.last_seen_s <= self.cooldown_s:
                alert = recent
            else:
                alert = self._raise(subject_id, source_id, timestamp_s, score, quality, frame_index)
                self._by_track[(source_id, track_id, subject_id)] = alert
                alert.track_ids.add(track_id)
                return AlertEvent.RAISED, alert
            self._by_track[(source_id, track_id, subject_id)] = alert
            alert.track_ids.add(track_id)

        alert.frames_seen += 1
        alert.last_seen_s = max(alert.last_seen_s, timestamp_s)
        if _better(score, quality, alert):
            alert.best_score, alert.best_quality, alert.best_frame_index = (
                score,
                quality,
                frame_index,
            )
            return AlertEvent.UPDATED, alert
        return None, alert

    def _take_number(self) -> int:
        number = self._counter
        self._counter += 1
        return number

    def _raise(self, subject_id, source_id, timestamp_s, score, quality, frame_index) -> LiveAlert:
        number = self._next_number_fn() if self._next_number_fn else self._take_number()
        alert = LiveAlert(
            alert_id=f"ALT-{number:04d}",
            subject_id=subject_id,
            source_id=source_id,
            raised_at=datetime.now().isoformat(timespec="seconds"),
            first_seen_s=timestamp_s,
            last_seen_s=timestamp_s,
            best_score=score,
            best_quality=quality,
            best_frame_index=frame_index,
        )
        self._latest[(subject_id, source_id)] = alert
        return alert
