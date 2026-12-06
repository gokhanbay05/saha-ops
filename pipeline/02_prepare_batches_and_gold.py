#!/usr/bin/env python3
"""
Splits data/reviews_raw.csv into 10 compact JSON batches for ABSA+XAI processing,
and generates a stratified 66-review sample in data/gold_labels_todo.json for
manual SemEval-2016 Task 5 ground-truth annotation.
"""

import csv
import json
import math
import random
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_CSV = ROOT / "data" / "02_processed" / "reviews_clean.csv"
BATCH_DIR = ROOT / "data" / "archive" / "absa_batches"
GOLD_TODO = ROOT / "data" / "04_validation" / "gold_labels_todo.json"

NUM_BATCHES = 10
GOLD_TARGET = 66
SEED = 42


def main() -> None:
    with RAW_CSV.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    batch_size = math.ceil(len(rows) / NUM_BATCHES)

    for i in range(NUM_BATCHES):
        chunk = rows[i * batch_size : (i + 1) * batch_size]
        out_path = BATCH_DIR / f"in_{i+1:02d}.json"
        compact = [
            {
                "review_id": r["review_id"],
                "branch_name": r["branch_name"],
                "platform": r["platform"],
                "date": r["date"],
                "rating": float(r["rating"]),
                "text": r["text"],
            }
            for r in chunk
        ]
        out_path.write_text(
            json.dumps(compact, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"Wrote {out_path.name}: {len(compact)} reviews ({compact[0]['review_id']}..{compact[-1]['review_id']})")

    # Stratified sample across (branch_name, platform, rating_bucket)
    rng = random.Random(SEED)
    buckets: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
    for r in rows:
        rating = float(r["rating"])
        if rating <= 2.0:
            rb = "low"
        elif rating < 4.0:
            rb = "mid"
        else:
            rb = "high"
        # Prefer reviews with at least 15 chars for informative gold evaluation
        if len(r["text"].strip()) >= 15:
            buckets[(r["branch_name"], r["platform"], rb)].append(r)

    # Sample proportionally with minimum 2 per non-empty bucket where possible
    selected: list[dict] = []
    selected_ids: set[str] = set()
    keys = sorted(buckets.keys())
    for k in keys:
        pool = buckets[k]
        rng.shuffle(pool)
        take = min(2, len(pool))
        for r in pool[:take]:
            if r["review_id"] not in selected_ids:
                selected.append(r)
                selected_ids.add(r["review_id"])

    # Top up to GOLD_TARGET proportionally across remaining informative reviews
    remaining = [
        r for r in rows if r["review_id"] not in selected_ids and len(r["text"].strip()) >= 15
    ]
    rng.shuffle(remaining)
    needed = max(0, GOLD_TARGET - len(selected))
    selected.extend(remaining[:needed])
    selected = selected[:GOLD_TARGET]
    selected.sort(key=lambda r: r["review_id"])

    gold_payload = {
        "instructions": {
            "categories": [
                "Siparis_Dogrulugu_Eksik",
                "Sicaklik_Tazelik_Paketleme",
                "Urun_Lezzet_Hijyen",
                "Teslimat_Hizi_Kurye",
                "Fiyat_Porsiyon_Deger",
                "Platform_Destek_Iade",
                "Belirsiz",
            ],
            "sentiments": ["negative", "positive", "neutral"],
            "note": "Her yorum icin 'gold_aspects' dizisine [{category, sentiment}] ekleyin. Yorumda birden fazla yon varsa hepsini ekleyin.",
        },
        "items": [
            {
                "review_id": r["review_id"],
                "branch_name": r["branch_name"],
                "platform": r["platform"],
                "date": r["date"],
                "rating": float(r["rating"]),
                "text": r["text"],
                "gold_aspects": [],
            }
            for r in selected
        ],
    }
    GOLD_TODO.write_text(
        json.dumps(gold_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nWrote {GOLD_TODO.name}: {len(selected)} stratified reviews ready for manual gold labeling.")


if __name__ == "__main__":
    main()
