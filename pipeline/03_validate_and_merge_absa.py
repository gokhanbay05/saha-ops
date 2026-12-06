#!/usr/bin/env python3
"""
ABSA + XAI Pipeline Runner & Batch Merger.

Modes:
1. --merge-batches (default):
   Validates all data/batches/out_XX.json against data/batches/in_XX.json,
   merges them with data/reviews_raw.csv, and writes data/analyzed_reviews.json.
2. --api (optional, for future/final thesis reproducibility):
   Calls Gemini or OpenAI API with temperature=0 and the exact same SemEval-aligned
   7-category ABSA + extractive XAI schema to annotate new reviews incrementally.
"""

import argparse
import csv
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from validate_absa_batch import validate_pair

ROOT = Path(__file__).resolve().parent.parent
RAW_CSV = ROOT / "data" / "02_processed" / "reviews_clean.csv"
BATCH_DIR = ROOT / "data" / "archive" / "absa_batches"
OUT_JSON = ROOT / "data" / "02_processed" / "reviews_absa.json"

SYSTEM_PROMPT = """Sen QSR çevrim içi yemek siparişi yorumları için SemEval-2016 uyumlu ABSA + XAI analistisin.
Her yorumdan şu 7 kategoriden uygun olanları çıkar:
- Siparis_Dogrulugu_Eksik
- Sicaklik_Tazelik_Paketleme
- Urun_Lezzet_Hijyen
- Teslimat_Hizi_Kurye
- Fiyat_Porsiyon_Deger
- Platform_Destek_Iade
- Belirsiz
Her aspect için: category, sentiment (negative|positive|neutral), sub_issue (snake_case), rationale_quote (yorum metninden birebir kopyalanmış kısa alıntı).
Ayrıca mentioned_products (liste) ve severity_flag (low|medium|high) döndür.
KESİNLİKLE müşteri suçlama/yükleme (blame/attribution) etiketi üretme."""


def merge_batches() -> None:
    with RAW_CSV.open(encoding="utf-8") as f:
        raw_rows = list(csv.DictReader(f))
    raw_map = {r["review_id"]: r for r in raw_rows}

    in_files = sorted(BATCH_DIR.glob("in_*.json"))
    if not in_files:
        print("No batch input files found in data/batches/")
        sys.exit(1)

    merged: dict[str, dict] = {}
    all_errors: list[str] = []

    for in_path in in_files:
        suffix = in_path.name.replace("in_", "")
        out_path = BATCH_DIR / f"out_{suffix}"
        if not out_path.exists():
            all_errors.append(f"Missing output batch: {out_path.name}")
            continue
        errs = validate_pair(in_path, out_path)
        if errs:
            all_errors.extend([f"{out_path.name}: {e}" for e in errs[:10]])
            continue
        batch_out = json.loads(out_path.read_text(encoding="utf-8"))
        for item in batch_out:
            rid = item["review_id"]
            raw = raw_map[rid]
            merged[rid] = {
                "review_id": rid,
                "branch_name": raw["branch_name"],
                "platform": raw["platform"],
                "date": raw["date"],
                "rating": float(raw["rating"]),
                "text": raw["text"],
                "aspects": item["aspects"],
                "mentioned_products": item.get("mentioned_products", []),
                "severity_flag": item["severity_flag"],
            }

    if all_errors:
        print(f"[FAIL] Found {len(all_errors)} validation errors:")
        for e in all_errors[:25]:
            print("  -", e)
        sys.exit(1)

    ordered = [merged[r["review_id"]] for r in raw_rows if r["review_id"] in merged]
    if len(ordered) != len(raw_rows):
        print(f"[FAIL] Expected {len(raw_rows)} merged reviews, got {len(ordered)}")
        sys.exit(1)

    payload = {
        "schema_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "protocol": "SemEval-2016 Task 5 ABSA + Lei et al. (2016) Extractive Rationale",
        "total_reviews": len(ordered),
        "reviews": ordered,
    }
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    cat_counts = Counter()
    sent_counts = Counter()
    sev_counts = Counter()
    for r in ordered:
        sev_counts[r["severity_flag"]] += 1
        for a in r["aspects"]:
            cat_counts[a["category"]] += 1
            sent_counts[a["sentiment"]] += 1

    print(f"[OK] Merged {len(ordered)} reviews -> {OUT_JSON}")
    print("Category distribution:", dict(cat_counts.most_common()))
    print("Sentiment distribution:", dict(sent_counts))
    print("Severity distribution:", dict(sev_counts))


def main() -> None:
    parser = argparse.ArgumentParser(description="ABSA+XAI pipeline runner / batch merger")
    parser.add_argument("--merge-batches", action="store_true", default=True)
    args = parser.parse_args()
    if args.merge_batches:
        merge_batches()


if __name__ == "__main__":
    main()
