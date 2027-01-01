"""Lightweight sliding-window in-memory rate limiter for AI endpoints."""

from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque
from typing import Callable

from fastapi import HTTPException, Request, status

_LOCK = threading.Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    """Clear all in-memory rate-limit buckets (used by automated tests)."""
    with _LOCK:
        _BUCKETS.clear()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


def rate_limit(scope: str, max_requests: int, window_sec: int = 60) -> Callable:
    """FastAPI dependency enforcing a per-IP sliding-window limit on expensive routes."""

    def _checker(request: Request) -> None:
        if os.getenv("RATE_LIMIT_DISABLED", "").strip().lower() in {"1", "true", "yes"}:
            return

        now = time.monotonic()
        key = f"{scope}:{_client_ip(request)}"

        with _LOCK:
            bucket = _BUCKETS[key]
            cutoff = now - window_sec
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= max_requests:
                retry_after = max(1, int(window_sec - (now - bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Çok fazla yapay zekâ isteği gönderildi. Lütfen {retry_after} saniye sonra tekrar deneyin.",
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

    return _checker
