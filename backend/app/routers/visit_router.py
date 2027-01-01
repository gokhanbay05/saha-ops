"""Hidden visitor telemetry routes (`/api/visit/*`), separate from `/api/analytics/*` QSR metrics."""

from __future__ import annotations

import json
import os
from typing import Any

from fastapi import APIRouter, Request, Response

from app.visitor_analytics import queue_session_summary

router = APIRouter(
    prefix="/api/visit",
    tags=["VisitAnalytics"],
    include_in_schema=False,
)


@router.get("/config")
def get_visit_config() -> dict[str, str]:
    return {"clarityProjectId": os.getenv("CLARITY_PROJECT_ID", "").strip()}


@router.post("/session", status_code=204)
async def ingest_visit_session(request: Request) -> Response:
    """Accept both application/json and CORS-safelisted text/plain sendBeacon payloads."""
    try:
        raw = await request.body()
        payload: Any = json.loads(raw.decode("utf-8")) if raw else None
        if isinstance(payload, dict):
            queue_session_summary(payload, request)
    except Exception:
        pass
    return Response(status_code=204)
