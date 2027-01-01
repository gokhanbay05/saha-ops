from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from google import genai
from sqlalchemy.orm import Session

from app.ai_tools import GEMINI_TOOL_DECLARATIONS, TOOL_LABELS_TR, execute_tool
from app.analytics import compute_branch_diagnosis
from app.models import AiRecommendation, Branch, Review, WorkspaceConfig

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

PRIMARY_MODEL = os.getenv("GEMINI_PRIMARY_MODEL", "gemini-3.5-flash-lite").strip()
FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite").strip()

MAX_TOOL_ROUNDS = 4

RECOMMENDATION_JSON_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "executive_summary": {
            "type": "string",
            "description": (
                "Veritabanı araçlarından topladığın tüm bulguları (kök neden, telemetri, rol model kıyaslaması, "
                "geçmiş süreçler ve gerçek müşteri yorumları) sentezleyen 2-3 cümlelik keskin yönetici özeti."
            ),
        },
        "benchmark_insight": {
            "type": "string",
            "description": (
                "Bu şubeyi bölgedeki en iyi çalışan rol model şubelerden biriyle (gerçek şube adı ve sayısal "
                "farklarıyla) somut biçimde kıyaslayan 1-2 cümle."
            ),
        },
        "priority_level": {
            "type": "string",
            "enum": ["kritik", "yuksek", "orta", "izleme"],
            "description": "Müdahale öncelik seviyesi.",
        },
        "suggested_title": {
            "type": "string",
            "description": "Aksiyon süreci için kısa, somut Türkçe başlık.",
        },
        "suggested_target_rate_pct": {
            "type": "number",
            "description": "Önümüzdeki 30 gün için gerçekçi hedef şikâyet yüzdesi (mevcut oranın altında).",
        },
        "action_steps": {
            "type": "array",
            "minItems": 3,
            "maxItems": 4,
            "items": {
                "type": "object",
                "properties": {
                    "step_title": {
                        "type": "string",
                        "description": "Kısa ve net adım başlığı (3-6 kelime).",
                    },
                    "detail": {
                        "type": "string",
                        "description": (
                            "Doğrudan veritabanındaki yorumlara, ürünlere, geçmiş saha notlarına, rol model farkına "
                            "ve varsa yönetici kısıtına dayanan somut, yarın sabah uygulanabilir operasyonel adım."
                        ),
                    },
                    "owner": {
                        "type": "string",
                        "description": "Sorumlu birim (ör. 'Restoran Müdürü', 'Grup Müdürü', '3P Platform Yönetimi', 'Merkez Kalite & Tedarik').",
                    },
                    "timeframe": {
                        "type": "string",
                        "description": "Uygulama süresi (ör. 'İlk 48 saat', '1. Hafta', '2-4 Hafta').",
                    },
                    "staff_delta": {
                        "type": "integer",
                        "description": (
                            "Bu adım vardiya kadrosuna ek çalışan gerektiriyorsa artış miktarı (0 ila 4). "
                            "Personel alımı/artışı içermeyen adımlarda veya personel kısıtı varsa kesinlikle 0 ver."
                        ),
                    },
                    "prep_delta_min": {
                        "type": "number",
                        "description": (
                            "Bu adımın mutfak hazırlık süresinde (dk) yaratması beklenen gerçekçi kısalma "
                            "(-3.0 ile 0.0 arası negatif sayı; ör. -1.2). Hazırlık süresini doğrudan etkilemiyorsa 0.0 ver."
                        ),
                    },
                    "process_weight": {
                        "type": "number",
                        "description": (
                            "Bu adımın kategoriye özgü operasyonel süreç iyileştirmesi yoluyla (ör. mutfak iş akışı, "
                            "stok/menü senkronizasyonu, kurye teslim koordinasyonu, kalite kontrol, ekip eğitimi veya "
                            "gerekiyorsa paketleme düzeni) şikâyet azaltma ağırlığı (0.05 ile 0.45 arası)."
                        ),
                    },
                },
                "required": [
                    "step_title",
                    "detail",
                    "owner",
                    "timeframe",
                    "staff_delta",
                    "prep_delta_min",
                    "process_weight",
                ],
                "additionalProperties": False,
            },
        },
        "evidence_highlights": {
            "type": "array",
            "minItems": 3,
            "maxItems": 4,
            "items": {
                "type": "string",
                "description": (
                    "Araştırmada veritabanından çıkardığın somut bir sayısal veya müşteri yorumu kanıtı "
                    "(örn. şube adı, oran, platform, ürün veya geçmiş saha notu referansıyla)."
                ),
            },
        },
        "action_plan_draft": {
            "type": "string",
            "description": "Grup Müdürünün tek tıkla Aksiyon Süreci formuna aktarabileceği maddeli ve net saha aksiyon planı.",
        },
    },
    "required": [
        "executive_summary",
        "benchmark_insight",
        "priority_level",
        "suggested_title",
        "suggested_target_rate_pct",
        "action_steps",
        "evidence_highlights",
        "action_plan_draft",
    ],
    "additionalProperties": False,
}

INVESTIGATOR_SYSTEM_INSTRUCTION = """Sen çok şubeli hızlı servis restoran (QSR) operasyonları konusunda uzman, veritabanı araçlarına doğrudan erişimi olan otonom bir Saha Karar Destek Analistisin.

Sana başlangıçta hedef marka, şube ve kategori bilgisi verilecek; GERÇEK verileri kendi başına aşağıdaki veritabanı araçlarını çağırarak toplaman gerekiyor:
- `get_branch_full_profile`: Şubenin 6 kategorideki tüm oranları ve aylık personel/sipariş/hazırlık/kurye serisi.
- `compare_with_benchmark_branches`: Bölgedeki aktif şubelerin sıralaması, en iyi rol model şubeler ve kıyaslama metrikleri.
- `search_reviews`: Şube ve bölge yorum arşivinde anahtar kelime, ürün, platform veya duygu (negative/positive) araması.
- `get_branch_action_history`: Şubenin açık/geçmiş aksiyon süreçleri ve Şube Müdürünün sahadan yazdığı gerçek geri bildirim notları.
- `get_region_cross_analysis`: Bölge çapraz regresyonu (r, R²) ve istatistiksel ilişki analizi.
- `get_simulation_and_calibration_insights`: Seçili kategori/şube için geçmiş doğrulanan aksiyonların gerçek başarı oranları, kalibrasyon çarpanı, güven skoru ve Tahmin vs. Gerçekleşen saha dersleri.

Araştırma Disiplini:
1. İlk turda MUTLAKA birden fazla aracı paralel çağırarak geniş açıdan fotoğraf çek (`get_branch_full_profile`, `compare_with_benchmark_branches`, `get_branch_action_history`, `search_reviews` ve `get_simulation_and_calibration_insights`).
2. İlk verilerde dikkat çeken bir ürün, platform, alt-sorun veya saha notu görürsen (örn. spesifik bir ürün, teslimat kanalı, vardiya yoğunluğu veya rol model şubenin olumlu yorumları), ikinci turda `search_reviews` veya `get_region_cross_analysis` ile derine in!
3. Geçmiş aksiyon kalibrasyon verilerini (`kalibrasyon_carpani`, `basari_orani_pct` ve `gecmis_tahmin_gercek_dersleri`) hedef belirlerken gerçekçilik referansı olarak kullan; ancak her şubeye aynı hazır kalıbı ezbere kopyalama.
4. Kullanıcı (Grup Müdürü) özel bir odak veya kısıt verdiyse (ör. 'yeni personel alma bütçemiz yok', 'sadece Trendyol'a odaklan'), araştırmanı ve çözüm önerilerini KESİNLİKLE o kısıta göre şekillendir.
5. Geçmiş aksiyonlarda zaten devam eden adımları veya Şube Müdürünün sahadan bildirdiği engelleri mutlaka hesaba kat.
6. Hiçbir veri uydurma; her iddianı araçlardan gelen gerçek sayılara, ürünlere ve müşteri yorumlarına dayandır.
7. Araştırman tamamlandığında elde ettiğin temel bulguları kısa ve net bir araştırma notu olarak özetle (ardından yapılandırılmış JSON karar çıktısı istenecektir)."""

SYNTHESIS_SYSTEM_INSTRUCTION = """Sen QSR Saha Karar Destek Danışmanısın.
Az önce veritabanı araçlarını kullanarak topladığın GERÇEK verilere, kıyaslamalara, geçmiş saha notlarına, kalibrasyon sonuçlarına ve müşteri yorumlarına dayanarak istenen JSON şemasında net, jargonsuz ve doğrudan yarın sabah uygulanabilir Türkçe aksiyon önerisi üret.

Kurallar:
- Yalnızca araçlardan elde ettiğin gerçek sayıları, şube adlarını, ürünleri ve müşteri bulgularını kullan.
- Jargon/klişe kullanma ("müşteri memnuniyetini artırmak", "holistik", "sinerji" vb. yasak).
- Her öneriyi bu şubenin gerçek müşteri yorumlarında öne çıkan spesifik ürün, alt-sorun, platform ve operasyon verilerine dayandır; yorumlarda geçmiyorsa ezbere jenerik paketleme/kontrol listesi maddesi ekleme.
- `benchmark_insight` alanında bölgedeki gerçek bir rol model şubeyle sayısal kıyas yap (tek şube varsa kendi aylık eğilimiyle kıyasla).
- Araştırmanda öne çıkan güçlü sayısal veya istatistiksel bulguları ve varsa doğrulanmış geçmiş başarı/kalibrasyon oranlarını kanıt maddelerinde (`evidence_highlights`) açıkça paylaş.
- `action_steps` adımları birbirinden farklı operasyonel kaldıraçlara (ör. mutfak/istasyon akışı, stok/menü senkronizasyonu, vardiya planlaması, kurye/platform koordinasyonu, ürün bazlı kalite kontrol) dağılsın; aynı fikri iki ayrı adımda tekrarlama.
- Her aksiyon adımının uygulama süresini (`timeframe`) saha gerçekçiliğine göre kendin tart; hızlı kontroller ile kalıcı süreç iyileştirmelerini gerçekçi vadelere ayır.
- Eğer Grup Müdürü özel bir kısıt/odak yazdıysa, her aksiyon adımının o kısıta %100 uymasını sağla.
- Eğer kullanıcı "Yeniden Üret" ile alternatif plan istediyse, önceki planda yer alan adım başlıklarını kesinlikle tekrar etme; verideki diğer kök neden veya operasyonel kaldıraçlara odaklanan farklı bir çözüm seti sun.
- Her aksiyon adımında `staff_delta`, `prep_delta_min` ve `process_weight` alanlarını adımın gerçek içeriğine göre tutarlı doldur (personel alımı yoksa `staff_delta: 0`; yönetici personel kısıtı yazdıysa tüm adımlarda `staff_delta: 0`).
- `suggested_target_rate_pct` mevcut şikâyet oranından gerçekçi ölçüde düşük olsun ve `get_simulation_and_calibration_insights` içindeki geçmiş kalibrasyon çarpanını dikkate alsın (çarpan < 1.0 ise aşırı iyimser hedef koyma; genelde 6-14 puan iyileşme, min 3.0)."""


def _format_record(rec: AiRecommendation, *, cached: bool) -> dict[str, Any]:
    parsed = json.loads(rec.payload_json)
    try:
        tool_trace = json.loads(rec.tool_trace_json or "[]")
    except (TypeError, ValueError):
        tool_trace = []
    return {
        "branch_id": rec.branch_id,
        "category": rec.category,
        "model_used": rec.model_used,
        "cached": cached,
        "evidence_count": rec.evidence_count,
        "manager_focus": rec.manager_focus or "",
        "tool_trace": tool_trace,
        "generated_at": (
            rec.updated_at.isoformat() if rec.updated_at else datetime.now(timezone.utc).isoformat()
        ),
        "recommendation": parsed,
    }


def get_cached_recommendation(
    db: Session, branch_id: int, category: str
) -> dict[str, Any] | None:
    rec = (
        db.query(AiRecommendation)
        .filter(AiRecommendation.branch_id == branch_id, AiRecommendation.category == category)
        .first()
    )
    if not rec:
        return None
    return _format_record(rec, cached=True)


def _extract_pending_calls(interaction: Any) -> list[Any]:
    steps = getattr(interaction, "steps", None) or []
    executed_ids = {
        getattr(s, "call_id", None) for s in steps if getattr(s, "type", None) == "function_result"
    }
    return [
        s
        for s in steps
        if getattr(s, "type", None) == "function_call" and getattr(s, "id", None) not in executed_ids
    ]


def _run_agentic_investigation(
    client: genai.Client,
    db: Session,
    *,
    model_name: str,
    brand_name: str,
    branch_count: int,
    total_reviews: int,
    branch_id: int,
    branch_name: str,
    category: str,
    category_label: str,
    kelley_label: str,
    kelley_owner: str,
    current_rate: float,
    region_avg: float,
    delta_pp: float,
    manager_focus: str,
    previous_step_titles: list[str] | None = None,
    force_refresh: bool = False,
) -> tuple[dict[str, Any], list[dict[str, Any]], int]:
    focus_block = (
        f"\nGRUP MÜDÜRÜNÜN ÖZEL ODAĞI / KISITI (Buna kesinlikle uy!):\n\"{manager_focus}\"\n"
        if manager_focus
        else "\nÖzel kısıt belirtilmedi; şubedeki en yüksek etkiyi yaratacak somut saha aksiyonlarını otonom araştır.\n"
    )
    avoid_block = ""
    if force_refresh and previous_step_titles:
        titles_str = "; ".join(previous_step_titles)
        avoid_block = (
            "\nYENİDEN ÜRETİM TALİMATI (ALTERNATİF PLAN İSTENİYOR):\n"
            f"Önceki öneride şu adımlar verilmişti: [{titles_str}]. "
            "Bunları aynen tekrar etme; yorumlardaki farklı ürün/alt-sorunlara veya farklı operasyonel "
            "kaldıraçlara odaklanan yeni ve alternatif bir aksiyon seti araştır.\n"
        )

    initial_prompt = (
        f"Hedef İnceleme:\n"
        f"- Marka / Çalışma Alanı: {brand_name} ({branch_count} aktif şube, {total_reviews} toplam yorum)\n"
        f"- Şube: {branch_name} (branch_id={branch_id})\n"
        f"- Sorun Kategorisi: {category_label} (category='{category}')\n"
        f"- Mevcut Oran: %{current_rate} (Bölge Ort.: %{region_avg}, Fark: {delta_pp:+.1f} puan)\n"
        f"- Kelley Kök Neden Teşhisi: {kelley_label} (Sorumlu: {kelley_owner})\n"
        f"{focus_block}{avoid_block}\n"
        f"Lütfen veritabanı araçlarını paralel kullanarak bu şubeyi geniş açıdan araştır "
        f"(diğer kategoriler, aylık telemetri, rol model şubelerle kıyas, geçmiş aksiyonlar/saha notları ve "
        f"gerçek müşteri yorumları). Gerekirse ikinci turda dikkat çeken ürün/alt-sorun veya istatistik için ek sorgu at."
    )

    tool_trace: list[dict[str, Any]] = []
    evidence_reviews_read = 0

    interaction = client.interactions.create(
        model=model_name,
        system_instruction=INVESTIGATOR_SYSTEM_INSTRUCTION,
        input=initial_prompt,
        tools=GEMINI_TOOL_DECLARATIONS,
        store=True,
        timeout=25.0,
    )

    for _round in range(MAX_TOOL_ROUNDS):
        pending_calls = _extract_pending_calls(interaction)
        if not pending_calls:
            break

        tool_results_input: list[dict[str, Any]] = []
        for fc in pending_calls:
            fn_name = str(getattr(fc, "name", ""))
            fn_id = str(getattr(fc, "id", ""))
            raw_args = getattr(fc, "arguments", None)
            if isinstance(raw_args, dict):
                fn_args = raw_args
            elif isinstance(raw_args, str):
                try:
                    fn_args = json.loads(raw_args)
                except ValueError:
                    fn_args = {}
            else:
                fn_args = {}

            tool_payload, summary_tr = execute_tool(db, fn_name, fn_args)
            if fn_name == "search_reviews" and isinstance(tool_payload, dict):
                evidence_reviews_read += len(tool_payload.get("ornek_yorumlar", []))

            tool_trace.append(
                {
                    "tool": fn_name,
                    "label": TOOL_LABELS_TR.get(fn_name, fn_name),
                    "args": fn_args,
                    "summary": summary_tr,
                }
            )
            tool_results_input.append(
                {
                    "type": "function_result",
                    "name": fn_name,
                    "call_id": fn_id,
                    "result": tool_payload,
                }
            )

        interaction = client.interactions.create(
            model=model_name,
            previous_interaction_id=interaction.id,
            system_instruction=INVESTIGATOR_SYSTEM_INSTRUCTION,
            input=tool_results_input,
            tools=GEMINI_TOOL_DECLARATIONS,
            store=True,
            timeout=25.0,
        )

    # Final Phase: Constrained Structured JSON Synthesis over full accumulated investigation context
    synthesis_prompt = (
        "Veritabanı araştırman tamamlandı. Şimdi topladığın tüm gerçek kanıtlara dayanarak "
        "yönetici karar çıktısını kesin olarak JSON şemasında üret."
        + (
            f" Grup Müdürünün özel kısıtını ('{manager_focus}') mutlaka aksiyonlara yansıt."
            if manager_focus
            else ""
        )
        + (
            f" Önceki plan adımlarından ({', '.join(previous_step_titles)}) farklı, alternatif bir yaklaşım kurgula."
            if force_refresh and previous_step_titles
            else ""
        )
    )
    final_interaction = client.interactions.create(
        model=model_name,
        previous_interaction_id=interaction.id,
        system_instruction=SYNTHESIS_SYSTEM_INSTRUCTION,
        input=synthesis_prompt,
        store=False,
        timeout=25.0,
        generation_config={"temperature": 0.75 if force_refresh else 0.45},
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": RECOMMENDATION_JSON_SCHEMA,
        },
    )

    raw_text = (final_interaction.output_text or "").strip()
    if not raw_text:
        raise RuntimeError(f"{model_name} sentez aşamasında boş yanıt döndürdü.")

    parsed = json.loads(raw_text)
    return parsed, tool_trace, evidence_reviews_read


def generate_branch_recommendation(
    db: Session,
    *,
    branch_id: int,
    category: str,
    user_id: int | None = None,
    force_refresh: bool = False,
    manager_focus: str = "",
) -> dict[str, Any]:
    clean_focus = (manager_focus or "").strip()

    # Use cache only when not forcing refresh AND focus matches cached focus (usually empty)
    if not force_refresh and not clean_focus:
        cached = get_cached_recommendation(db, branch_id, category)
        if cached is not None:
            return cached

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY tanımlı değil. Lütfen backend/.env dosyasına Gemini API anahtarınızı ekleyin."
        )

    diag = compute_branch_diagnosis(db, branch_id=branch_id, category=category)
    d = diag["diagnosis"]
    current_rate = float(d["rate_pct"])

    ws_cfg = db.query(WorkspaceConfig).first()
    brand_name = (ws_cfg.brand_name if ws_cfg and ws_cfg.brand_name else "saha").strip()
    branch_count = db.query(Branch).filter(Branch.is_active.is_(True)).count()
    total_reviews = db.query(Review).count()

    # Extract previous step titles so regenerate (`force_refresh`) explores a genuinely distinct angle
    previous_step_titles: list[str] = []
    if force_refresh:
        prev_rec = (
            db.query(AiRecommendation)
            .filter(AiRecommendation.branch_id == branch_id, AiRecommendation.category == category)
            .first()
        )
        if prev_rec and prev_rec.payload_json:
            try:
                prev_payload = json.loads(prev_rec.payload_json)
                previous_step_titles = [
                    str(s.get("step_title", "")).strip()
                    for s in prev_payload.get("action_steps", [])
                    if s.get("step_title")
                ]
            except (TypeError, ValueError):
                previous_step_titles = []

    client = genai.Client(api_key=api_key)
    models_to_try = [PRIMARY_MODEL]
    if FALLBACK_MODEL and FALLBACK_MODEL != PRIMARY_MODEL:
        models_to_try.append(FALLBACK_MODEL)

    last_error: Exception | None = None
    parsed_result: dict[str, Any] | None = None
    tool_trace: list[dict[str, Any]] = []
    evidence_count = 0
    model_used = PRIMARY_MODEL

    for model_name in models_to_try:
        try:
            parsed_result, tool_trace, evidence_count = _run_agentic_investigation(
                client,
                db,
                model_name=model_name,
                brand_name=brand_name,
                branch_count=branch_count,
                total_reviews=total_reviews,
                branch_id=branch_id,
                branch_name=diag["branch"]["short_name"],
                category=category,
                category_label=diag["selected_category_label"],
                kelley_label=d["label"],
                kelley_owner=d["owner"],
                current_rate=current_rate,
                region_avg=float(d["region_avg_pct"]),
                delta_pp=float(d["delta_pp"]),
                manager_focus=clean_focus,
                previous_step_titles=previous_step_titles,
                force_refresh=force_refresh,
            )
            model_used = model_name
            break
        except Exception as exc:
            last_error = exc
            continue

    if parsed_result is None:
        raise RuntimeError(f"Gemini Agentic SQL-RAG öneri üretemedi: {last_error}")

    # Sanity-clamp realistic target rate
    try:
        target = float(parsed_result.get("suggested_target_rate_pct", max(3.0, current_rate - 8.0)))
        if current_rate > 4.0:
            target = min(max(2.0, target), round(current_rate - 1.0, 1))
        parsed_result["suggested_target_rate_pct"] = round(target, 1)
    except (TypeError, ValueError):
        parsed_result["suggested_target_rate_pct"] = round(max(3.0, current_rate - 8.0), 1)

    now = datetime.now(timezone.utc)
    existing = (
        db.query(AiRecommendation)
        .filter(AiRecommendation.branch_id == branch_id, AiRecommendation.category == category)
        .first()
    )
    if existing:
        existing.model_used = model_used
        existing.payload_json = json.dumps(parsed_result, ensure_ascii=False)
        existing.tool_trace_json = json.dumps(tool_trace, ensure_ascii=False)
        existing.manager_focus = clean_focus
        existing.evidence_count = evidence_count
        existing.generated_by_id = user_id
        existing.updated_at = now
        rec = existing
    else:
        rec = AiRecommendation(
            branch_id=branch_id,
            category=category,
            model_used=model_used,
            payload_json=json.dumps(parsed_result, ensure_ascii=False),
            tool_trace_json=json.dumps(tool_trace, ensure_ascii=False),
            manager_focus=clean_focus,
            evidence_count=evidence_count,
            generated_by_id=user_id,
            created_at=now,
            updated_at=now,
        )
        db.add(rec)

    db.commit()
    db.refresh(rec)
    return _format_record(rec, cached=False)


def get_ai_status() -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    return {
        "configured": bool(api_key),
        "primary_model": PRIMARY_MODEL,
        "fallback_model": FALLBACK_MODEL,
        "mode": "agentic_sql_rag",
        "tools_count": len(GEMINI_TOOL_DECLARATIONS),
    }
