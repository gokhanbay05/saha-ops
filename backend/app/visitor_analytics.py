"""Portfolio visitor analytics service (GeoIP, UA parsing, debounced Resend / relay email)."""

from __future__ import annotations

import asyncio
import html
import logging
import os
import re
import time
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

import httpx
from fastapi import Request

logger = logging.getLogger(__name__)

PROJECT_NAME = "Saha"

BOT_REGEX = re.compile(
    r"bot|crawl|spider|slurp|facebookexternalhit|linkedinbot|whatsapp|telegrambot|"
    r"twitterbot|discordbot|slackbot|headless|lighthouse|pagespeed|pingdom|uptime|"
    r"cron-job|curl|wget|python-requests|go-http-client|axios|postman",
    re.IGNORECASE,
)

PRIVATE_IP_REGEX = re.compile(
    r"^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|::1$|fc00:|fd00:|fe80:|localhost)",
    re.IGNORECASE,
)

GEO_CACHE_TTL_SEC = 24 * 60 * 60
SESSION_DEBOUNCE_SEC = 25.0
SENT_TTL_SEC = 60 * 60

_geo_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_pending_sessions: dict[str, tuple[dict[str, Any], asyncio.Task[None]]] = {}
_sent_session_ids: dict[str, float] = {}


def _cleanup_expired() -> None:
    now = time.time()
    for ip, (ts, _) in list(_geo_cache.items()):
        if now - ts > GEO_CACHE_TTL_SEC:
            _geo_cache.pop(ip, None)
    for sid, ts in list(_sent_session_ids.items()):
        if now - ts > SENT_TTL_SEC:
            _sent_session_ids.pop(sid, None)


def is_bot_user_agent(ua: str) -> bool:
    return not ua or bool(BOT_REGEX.search(ua))


def extract_client_ip(request: Request) -> str:
    """Extract the real visitor IP behind Cloudflare Pages / Render reverse proxies."""
    for header in ("cf-connecting-ip", "x-forwarded-for", "true-client-ip", "x-real-ip"):
        raw = request.headers.get(header)
        if not raw:
            continue
        first = raw.split(",")[0].strip().removeprefix("::ffff:")
        if first and not PRIVATE_IP_REGEX.search(first):
            return first
    if request.client and request.client.host:
        return request.client.host.removeprefix("::ffff:")
    return ""


def parse_user_agent(ua: str) -> dict[str, str]:
    os_name = "Bilinmiyor"
    if re.search(r"iPhone|iPad|iPod", ua, re.IGNORECASE):
        os_name = "iOS"
    elif re.search(r"Android", ua, re.IGNORECASE):
        os_name = "Android"
    elif re.search(r"Mac OS X|Macintosh", ua, re.IGNORECASE):
        os_name = "macOS"
    elif re.search(r"Windows", ua, re.IGNORECASE):
        os_name = "Windows"
    elif re.search(r"Linux", ua, re.IGNORECASE):
        os_name = "Linux"

    device = "Masaüstü"
    if re.search(r"iPad|Tablet", ua, re.IGNORECASE):
        device = "Tablet"
    elif re.search(r"Mobile|iPhone|Android", ua, re.IGNORECASE):
        device = "Mobil"

    browser = "Bilinmiyor"
    if re.search(r"Edg/", ua, re.IGNORECASE):
        browser = "Edge"
    elif re.search(r"OPR/|Opera", ua, re.IGNORECASE):
        browser = "Opera"
    elif re.search(r"Chrome/", ua, re.IGNORECASE):
        browser = "Chrome"
    elif re.search(r"Safari/", ua, re.IGNORECASE):
        browser = "Safari"
    elif re.search(r"Firefox/", ua, re.IGNORECASE):
        browser = "Firefox"

    return {"os": os_name, "device": device, "browser": browser}


async def lookup_geo_ip(ip: str) -> dict[str, Any]:
    if not ip or PRIVATE_IP_REGEX.search(ip):
        return {
            "city": "Yerel Ağ",
            "region": "",
            "country": "Local",
            "isp": "Localhost / LAN",
            "org": "",
            "asn": "",
            "flags": [],
        }

    cached = _geo_cache.get(ip)
    if cached and time.time() - cached[0] < GEO_CACHE_TTL_SEC:
        return cached[1]

    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            resp = await client.get(
                f"http://ip-api.com/json/{ip}",
                params={"fields": "status,country,countryCode,regionName,city,isp,org,as,mobile,proxy,hosting"},
            )
            data = resp.json()
            if resp.status_code == 200 and data.get("status") == "success":
                flags = []
                if data.get("mobile"):
                    flags.append("Mobil Ağ")
                if data.get("proxy"):
                    flags.append("VPN/Proxy")
                if data.get("hosting"):
                    flags.append("Veri Merkezi/Sunucu")
                geo = {
                    "city": data.get("city") or "Bilinmiyor",
                    "region": data.get("regionName") or "",
                    "country": data.get("country") or "Bilinmiyor",
                    "isp": data.get("isp") or "Bilinmiyor",
                    "org": data.get("org") or "",
                    "asn": data.get("as") or "",
                    "flags": flags,
                }
                _geo_cache[ip] = (time.time(), geo)
                return geo
    except Exception as exc:
        logger.debug("GeoIP lookup skipped: %s", exc)

    return {"city": "Bilinmiyor", "region": "", "country": "", "isp": "Bilinmiyor", "org": "", "asn": "", "flags": []}


def _format_duration(sec: int) -> str:
    sec = max(1, int(sec or 1))
    if sec < 60:
        return f"{sec} sn"
    mins, rem = divmod(sec, 60)
    return f"{mins} dk {rem} sn" if rem else f"{mins} dk"


def _build_email_content(
    session: dict[str, Any], geo: dict[str, Any], ua_info: dict[str, str], ip: str
) -> tuple[str, str]:
    esc = html.escape
    location_parts = [p for p in (geo.get("city"), geo.get("country")) if p]
    location_text = ", ".join(location_parts) or "Bilinmeyen Konum"
    duration_text = _format_duration(int(session.get("durationSec") or 1))

    src = str(session.get("source") or "").strip()
    ref = str(session.get("referrer") or "").strip()
    source_label = f"{src} ({ref})" if (src and ref) else (src or ref or "Doğrudan Giriş")

    visit_count = int(session.get("visitCount") or 1)
    visit_badge = f"Tekrar Ziyaret (#{visit_count})" if visit_count > 1 else "İlk Ziyaret"
    org_text = geo.get("org") or geo.get("isp") or "Bilinmiyor"
    flags = geo.get("flags") or []
    flags_html = (
        f'<span style="background:#fef3c7;color:#92400e;padding:2px 6px;border-radius:4px;font-size:12px;margin-left:6px;">{esc(" · ".join(flags))}</span>'
        if flags
        else ""
    )

    events = session.get("events") or []
    timeline_rows = "".join(
        f'<tr><td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;color:#6b7280;">+{int(e.get("offsetMs", 0)) // 1000}s</td>'
        f'<td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;font-weight:600;">{esc(str(e.get("type", "")))}</td>'
        f'<td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;">{esc(str(e.get("detail", "")))}</td></tr>'
        for e in events[:60]
    ) or '<tr><td colspan="3" style="padding:8px 10px;color:#9ca3af;">Olay kaydı yok.</td></tr>'

    tr_now = datetime.now(ZoneInfo("Europe/Istanbul")).strftime("%d.%m.%Y %H:%M")
    src_prefix = f"[{src.upper()}] " if src else ""
    subject = f"{src_prefix}{PROJECT_NAME} Ziyaret · {location_text} ({duration_text})"

    body_html = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;color:#111;line-height:1.5;">
      <div style="background:#171717;color:#fff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:12px;opacity:0.75;text-transform:uppercase;letter-spacing:0.6px;">{PROJECT_NAME} Ziyaret Özeti · {tr_now}</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px;">{esc(location_text)} — {esc(duration_text)}</div>
      </div>
      <div style="border:1px solid #e5e7eb;border-top:none;padding:20px 22px;border-radius:0 0 10px 10px;background:#fff;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:18px;">
          <tr><td style="padding:5px 0;color:#6b7280;width:155px;">Kaynak / Referrer</td><td style="padding:5px 0;font-weight:600;">{esc(source_label)}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">Ziyaret Durumu</td><td style="padding:5px 0;">{esc(visit_badge)}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">ISP / Kurum</td><td style="padding:5px 0;font-weight:600;">{esc(org_text)}{flags_html}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">IP Adresi</td><td style="padding:5px 0;font-family:monospace;">{esc(ip or "Bilinmiyor")}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">Cihaz / OS / Tarayıcı</td><td style="padding:5px 0;">{esc(f"{ua_info['device']} · {ua_info['os']} · {ua_info['browser']}")}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">Giriş Sayfası</td><td style="padding:5px 0;font-family:monospace;">{esc(str(session.get("landingPath") or "/"))}</td></tr>
          <tr><td style="padding:5px 0;color:#6b7280;">Süre</td><td style="padding:5px 0;font-weight:600;">{esc(duration_text)}</td></tr>
        </table>
        <h3 style="margin:0 0 8px;font-size:13px;color:#4b5563;text-transform:uppercase;">Yapılan İşlemler ({len(events)})</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #eee;">
          <thead>
            <tr style="background:#f9fafb;text-align:left;">
              <th style="padding:6px 10px;border-bottom:1px solid #e5e7eb;width:65px;">Süre</th>
              <th style="padding:6px 10px;border-bottom:1px solid #e5e7eb;width:120px;">Tür</th>
              <th style="padding:6px 10px;border-bottom:1px solid #e5e7eb;">Detay</th>
            </tr>
          </thead>
          <tbody>{timeline_rows}</tbody>
        </table>
      </div>
    </div>
    """
    return subject, body_html


async def _send_resend_email(subject: str, body_html: str) -> bool:
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    to_email = os.getenv("ANALYTICS_NOTIFY_EMAIL", "").strip()
    from_email = os.getenv("ANALYTICS_FROM_EMAIL", "Saha Analytics <onboarding@resend.dev>").strip()
    if not api_key or not to_email:
        return False
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={"from": from_email, "to": [to_email], "subject": subject, "html": body_html},
            )
            return resp.status_code < 400
    except Exception as exc:
        logger.warning("Resend analytics error: %s", exc)
        return False


async def _relay_to_mailer(session: dict[str, Any], ip: str, ua: str) -> bool:
    relay_url = os.getenv("ANALYTICS_RELAY_URL", "").strip()
    if not relay_url:
        return False
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                relay_url,
                json={
                    **session,
                    "project": PROJECT_NAME,
                    "forwardedIp": ip,
                    "forwardedUa": ua,
                    "immediate": True,
                },
            )
            return resp.status_code < 400
    except Exception as exc:
        logger.warning("Analytics relay error: %s", exc)
        return False


async def _delayed_send(session_id: str, session: dict[str, Any], ip: str, ua: str) -> None:
    try:
        await asyncio.sleep(SESSION_DEBOUNCE_SEC)
    except asyncio.CancelledError:
        return

    _pending_sessions.pop(session_id, None)
    if session_id in _sent_session_ids:
        return
    _sent_session_ids[session_id] = time.time()

    if os.getenv("RESEND_API_KEY", "").strip() and os.getenv("ANALYTICS_NOTIFY_EMAIL", "").strip():
        geo = await lookup_geo_ip(ip)
        ua_info = parse_user_agent(ua)
        subject, body_html = _build_email_content(session, geo, ua_info, ip)
        await _send_resend_email(subject, body_html)
    else:
        await _relay_to_mailer(session, ip, ua)


def queue_session_summary(payload: dict[str, Any], request: Request) -> None:
    """Buffer and debounce a visitor session summary before dispatching notification."""
    _cleanup_expired()

    ua = request.headers.get("user-agent", "")
    if is_bot_user_agent(ua):
        return

    session_id = str(payload.get("sessionId") or "").strip()[:80]
    if not session_id or session_id in _sent_session_ids:
        return

    ip = extract_client_ip(request)
    existing = _pending_sessions.get(session_id)
    prev_session = None
    if existing:
        prev_session, prev_task = existing
        prev_task.cancel()

    raw_events = payload.get("events")
    events = (
        raw_events[:60]
        if isinstance(raw_events, list)
        else (prev_session.get("events", []) if prev_session else [])
    )

    session = {
        "sessionId": session_id,
        "visitorId": str(payload.get("visitorId") or "")[:64],
        "visitCount": int(payload.get("visitCount") or 1),
        "previousVisitAt": payload.get("previousVisitAt"),
        "source": str(payload.get("source") or "")[:64],
        "referrer": str(payload.get("referrer") or "")[:200],
        "landingPath": str(payload.get("landingPath") or "/")[:200],
        "screen": str(payload.get("screen") or "")[:32],
        "language": str(payload.get("language") or "")[:32],
        "timezone": str(payload.get("timezone") or "")[:64],
        "durationSec": max(
            int(payload.get("durationSec") or 0),
            int(prev_session.get("durationSec") or 0) if prev_session else 0,
        ),
        "events": events,
    }

    task = asyncio.create_task(_delayed_send(session_id, session, ip, ua))
    _pending_sessions[session_id] = (session, task)
