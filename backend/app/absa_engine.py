from __future__ import annotations

import json
import os
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai
from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, OPERATIONAL_CATEGORIES
from app.models import ReviewAspect

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

PRIMARY_MODEL = os.getenv("GEMINI_PRIMARY_MODEL", "gemini-3.5-flash-lite").strip()
FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite").strip()

ALLOWED_CATEGORIES: list[str] = [*OPERATIONAL_CATEGORIES, "Belirsiz"]
VALID_CATEGORIES_SET: set[str] = set(ALLOWED_CATEGORIES)
VALID_SENTIMENTS: set[str] = {"negative", "positive", "neutral"}
VALID_SEVERITIES: set[str] = {"low", "medium", "high"}

ABSA_BATCH_JSON_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "results": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "external_id": {
                        "type": "string",
                        "description": "Girdi yorumunun birebir external_id değeri.",
                    },
                    "severity_flag": {
                        "type": "string",
                        "enum": ["low", "medium", "high"],
                        "description": "Operasyonel risk şiddeti (olumlu/hafif: low, orta şikayet: medium, ciddi/kritik şikayet: high).",
                    },
                    "mentioned_products": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Yorumda geçen somut menü ürünleri (örn. Whopper, Patates Kızartması, Kola, Sarımsaklı Mayonez).",
                    },
                    "aspects": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 4,
                        "items": {
                            "type": "object",
                            "properties": {
                                "category": {
                                    "type": "string",
                                    "enum": ALLOWED_CATEGORIES,
                                    "description": "6 operasyonel kategoriden biri veya ayrışmıyorsa Belirsiz.",
                                },
                                "sentiment": {
                                    "type": "string",
                                    "enum": ["negative", "positive", "neutral"],
                                    "description": "İlgili operasyonel boyuttaki müşteri duygu durumu.",
                                },
                                "sub_issue": {
                                    "type": "string",
                                    "description": "Kısa ve somut Türkçe alt başlık (2-6 kelime, örn. 'Eksik sos ve içecek', 'Sıcak ve hızlı teslimat').",
                                },
                                "rationale_quote": {
                                    "type": "string",
                                    "description": "Yorum metninden doğrudan alınan kısa kanıt alıntısı.",
                                },
                            },
                            "required": ["category", "sentiment", "sub_issue", "rationale_quote"],
                        },
                    },
                },
                "required": ["external_id", "severity_flag", "mentioned_products", "aspects"],
            },
        }
    },
    "required": ["results"],
}

CATEGORY_GUIDE_TEXT = "\n".join(
    f"- {cat}: {CATEGORY_META[cat]['label']} — {CATEGORY_META[cat]['description']}"
    for cat in ALLOWED_CATEGORIES
)

ABSA_SYSTEM_INSTRUCTION = (
    "Sen hızlı servis restoran (QSR) zincirleri için çalışan uzman bir Türkçe ABSA "
    "(Aspect-Based Sentiment Analysis) sınıflandırıcısısın.\n"
    "Görevin: Verilen her müşteri yorumu için somut operasyonel boyutları (aspects), "
    "duygu durumunu (sentiment), alt sorunu (sub_issue), kanıt alıntısını (rationale_quote), "
    "geçen ürünleri (mentioned_products) ve şiddet seviyesini (severity_flag) belirlemek.\n\n"
    f"Geçerli kategoriler:\n{CATEGORY_GUIDE_TEXT}\n\n"
    "Kurallar:\n"
    "1. Her yorum için en az 1, en fazla 4 aspect üret. Yalnızca yorumda gerçekten geçen boyutları çıkar.\n"
    "2. Olumlu yorumlarda da ilgili operasyonel kategoriyi (örn. hızlı teslimat -> Teslimat_Hizi_Kurye, "
    "sıcak/taze -> Sicaklik_Tazelik_Paketleme, lezzetli -> Urun_Lezzet_Hijyen) sentiment='positive' ile etiketle.\n"
    "3. severity_flag: olumlu veya önemsiz notlar 'low'; standart tekil şikayetler 'medium'; "
    "hijyen/çiğ ürün/eksik ana menü/ağır gecikme/dökülme/iade krizleri 'high'.\n"
    "4. Tüm external_id değerlerini girdideki sırayla ve birebir koru.\n"
    "5. Sadece JSON şemasına tam uyumlu yanıt döndür."
)


def _load_verified_few_shot_block(db: Session, limit: int = 6) -> str:
    """Build a compact dynamic few-shot block from analyst-verified gold aspects."""
    rows = (
        db.query(ReviewAspect)
        .options(joinedload(ReviewAspect.review))
        .filter(ReviewAspect.verified_by_analyst.is_(True))
        .order_by(ReviewAspect.updated_at.desc(), ReviewAspect.id.desc())
        .limit(limit)
        .all()
    )
    if not rows:
        return ""

    lines = ["Analist tarafından doğrulanmış güncel örnek etiketler (bunları referans al):"]
    for idx, asp in enumerate(rows, start=1):
        rev = asp.review
        if not rev:
            continue
        snippet = (rev.text or "").replace("\n", " ").strip()[:180]
        lines.append(
            f"{idx}. Yorum (Puan {rev.rating:.0f}, {rev.platform}): \"{snippet}\" -> "
            f"category={asp.category}, sentiment={asp.sentiment}, sub_issue=\"{asp.sub_issue}\""
        )
    return "\n".join(lines) if len(lines) > 1 else ""


def _sanitize_batch_output(
    raw_results: list[dict[str, Any]],
    raw_reviews: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Validate and normalize Gemini structured output against allowed categories and enums."""
    rating_by_id = {str(r["external_id"]): float(r.get("rating", 3.0)) for r in raw_reviews}
    valid_ids = set(rating_by_id.keys())
    cleaned: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for item in raw_results:
        if not isinstance(item, dict):
            continue
        ext_id = str(item.get("external_id") or "").strip()
        if not ext_id or ext_id not in valid_ids or ext_id in seen_ids:
            continue
        seen_ids.add(ext_id)

        severity = str(item.get("severity_flag") or "low").strip().lower()
        if severity not in VALID_SEVERITIES:
            severity = "high" if rating_by_id[ext_id] <= 1.5 else "medium" if rating_by_id[ext_id] <= 2.5 else "low"

        raw_products = item.get("mentioned_products") or []
        products = [
            str(p).strip()[:80]
            for p in raw_products
            if isinstance(p, str) and p.strip()
        ][:8]

        raw_aspects = item.get("aspects") or []
        aspects: list[dict[str, str]] = []
        for asp in raw_aspects:
            if not isinstance(asp, dict):
                continue
            cat = str(asp.get("category") or "Belirsiz").strip()
            if cat not in VALID_CATEGORIES_SET:
                cat = "Belirsiz"
            sent = str(asp.get("sentiment") or "neutral").strip().lower()
            if sent not in VALID_SENTIMENTS:
                sent = "negative" if rating_by_id[ext_id] <= 2.5 else "positive" if rating_by_id[ext_id] >= 4.0 else "neutral"
            sub_issue = str(asp.get("sub_issue") or "").strip()[:120]
            quote = str(asp.get("rationale_quote") or "").strip()[:240]
            aspects.append(
                {
                    "category": cat,
                    "sentiment": sent,
                    "sub_issue": sub_issue or CATEGORY_META[cat]["short"],
                    "rationale_quote": quote,
                }
            )

        if not aspects:
            fallback_sent = (
                "negative"
                if rating_by_id[ext_id] <= 2.5
                else "positive"
                if rating_by_id[ext_id] >= 4.0
                else "neutral"
            )
            aspects.append(
                {
                    "category": "Belirsiz",
                    "sentiment": fallback_sent,
                    "sub_issue": "Genel değerlendirme",
                    "rationale_quote": "",
                }
            )

        cleaned.append(
            {
                "external_id": ext_id,
                "severity_flag": severity,
                "mentioned_products": products,
                "aspects": aspects,
            }
        )

    return cleaned


def classify_reviews_batch(
    db: Session,
    raw_reviews: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int]:
    """Classify a batch of raw reviews purely via Gemini API Structured Output.

    Raises RuntimeError if GEMINI_API_KEY is missing or Gemini fails (no heuristic fallback).
    """
    if not raw_reviews:
        return [], 0

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY tanımlı değil. Canlı ABSA sınıflandırması için backend/.env dosyasına API anahtarı ekleyin."
        )

    few_shot_block = _load_verified_few_shot_block(db, limit=6)
    batch_payload = [
        {
            "external_id": str(r["external_id"]),
            "branch_code": str(r.get("branch_code", "")),
            "platform": str(r.get("platform", "")),
            "rating": float(r.get("rating", 3.0)),
            "review_date": str(r.get("review_date", "")),
            "text": str(r.get("text", "")),
        }
        for r in raw_reviews
    ]

    prompt_parts = []
    if few_shot_block:
        prompt_parts.append(few_shot_block)
    prompt_parts.append(
        "Aşağıdaki müşteri yorumlarını analiz et ve her biri için ABSA JSON çıktısını üret:\n"
        + json.dumps(batch_payload, ensure_ascii=False)
    )
    user_prompt = "\n\n".join(prompt_parts)

    client = genai.Client(api_key=api_key)
    models_to_try = [PRIMARY_MODEL]
    if FALLBACK_MODEL and FALLBACK_MODEL != PRIMARY_MODEL:
        models_to_try.append(FALLBACK_MODEL)

    started = time.perf_counter()
    last_error: Exception | None = None

    for model_name in models_to_try:
        try:
            interaction = client.interactions.create(
                model=model_name,
                system_instruction=ABSA_SYSTEM_INSTRUCTION,
                input=user_prompt,
                store=False,
                timeout=30.0,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": ABSA_BATCH_JSON_SCHEMA,
                },
            )
            raw_text = (getattr(interaction, "output_text", None) or "").strip()
            if not raw_text:
                raise RuntimeError(f"{model_name} boş ABSA yanıtı döndürdü.")

            parsed = json.loads(raw_text)
            raw_results = parsed.get("results") if isinstance(parsed, dict) else None
            if not isinstance(raw_results, list) or not raw_results:
                raise RuntimeError(f"{model_name} geçerli 'results' dizisi döndürmedi.")

            cleaned = _sanitize_batch_output(raw_results, raw_reviews)
            if not cleaned:
                raise RuntimeError(f"{model_name} girdi external_id değerleriyle eşleşen sonuç üretmedi.")

            duration_ms = int((time.perf_counter() - started) * 1000)
            return cleaned, duration_ms
        except Exception as exc:
            last_error = exc
            continue

    raise RuntimeError(f"Gemini ABSA sınıflandırması başarısız oldu: {last_error}")
