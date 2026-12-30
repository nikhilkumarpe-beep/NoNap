"""Time-based prototype rules. All timestamps come from the server's monotonic clock."""
from math import isfinite
from time import monotonic


class HysteresisBuffer:
    """Require continuous evidence. One stream owns exactly one instance."""

    def __init__(self, *, warning=1.0, alarm=3.0, recovery=2.0, max_gap=1.0):
        if not (0 < warning < alarm and recovery > 0 and max_gap > 0):
            raise ValueError("Invalid timing configuration")
        self.warning, self.alarm = warning, alarm
        self.recovery, self.max_gap = recovery, max_gap
        self.blink_count = self.yawn_count = 0
        self.latched = False
        self.interrupt()

    def interrupt(self):
        # Missing observations cannot accumulate closure or clear a previous alarm.
        self.last = self.closed = self.narrow = self.opened = self.yawning = None
        self.yawn_recorded = False
        self.state = "UNKNOWN"
        return self.state

    def update(self, ear, mar, now=None):
        now = monotonic() if now is None else now
        if not all(isfinite(v) for v in (now, ear, mar)) or min(ear, mar) < 0:
            return self.interrupt()
        if self.last is not None and not 0 < now - self.last <= self.max_gap:
            self.interrupt()
        self.last = now
        if ear < 0.25:
            if self.closed is None:
                self.closed = now
            if now - self.closed >= self.alarm:
                self.latched = True
        else:
            if self.closed is not None and now - self.closed < self.warning:
                self.blink_count += 1
            self.closed = None

        if mar > 0.60:
            if self.yawning is None:
                self.yawning = now
            if not self.yawn_recorded and now - self.yawning >= self.warning:
                self.yawn_count += 1
                self.yawn_recorded = True
        else:
            self.yawning = None
            self.yawn_recorded = False

        if ear < 0.30:
            self.opened = None
            if self.narrow is None:
                self.narrow = now
        else:
            self.narrow = None
            if self.opened is None:
                self.opened = now
            if now - self.opened >= self.recovery:
                self.latched = False

        if self.latched:
            self.state = "DROWSY"
        elif self.yawn_recorded or (self.narrow is not None and now - self.narrow >= self.warning):
            self.state = "CAUTION"
        else:
            self.state = "ALERT"
        return self.state
