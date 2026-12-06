#!/usr/bin/env python3
"""
SemEval-2016 Task 5 (Pontiki et al., 2016) ABSA Evaluation Script.
Computes:
- Micro-F1, Precision, Recall for Aspect Category Detection (Slot 1)
- Polarity Accuracy on matched (review_id, category) pairs (Slot 3)
- Per-category Precision / Recall / F1 breakdown

Reads:
  data/gold_labels.json (user-annotated ground truth)
  data/analyzed_reviews.json (model predictions)
Writes:
  data/evaluation_metrics.json
"""

import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GOLD_PATH = ROOT / "data" / "04_validation" / "gold_labels.json"
PRED_PATH = ROOT / "data" / "02_processed" / "reviews_absa.json"
METRICS_OUT = ROOT / "data" / "04_validation" / "evaluation_metrics.json"


def evaluate(gold_path: Path, pred_path: Path) -> dict:
    gold_raw = json.loads(gold_path.read_text(encoding="utf-8"))
    gold_items = gold_raw["items"] if isinstance(gold_raw, dict) else gold_raw
    pred_raw = json.loads(pred_path.read_text(encoding="utf-8"))
    pred_map = {r["review_id"]: r for r in pred_raw["reviews"]}

    tp = fp = fn = 0
    pol_correct = pol_total = 0
    per_cat = defaultdict(lambda: {"tp": 0, "fp": 0, "fn": 0})
    annotated_count = 0

    for item in gold_items:
        gold_aspects = item.get("gold_aspects", [])
        if not gold_aspects:
            continue
        rid = item["review_id"]
        if rid not in pred_map:
            continue
        annotated_count += 1

        # Unique category -> dominant sentiment in gold and pred
        gold_cats: dict[str, str] = {}
        for a in gold_aspects:
            gold_cats[a["category"]] = a["sentiment"]

        pred_cats: dict[str, str] = {}
        for a in pred_map[rid]["aspects"]:
            # If duplicate category appears, prioritize negative for conservative complaint eval
            if a["category"] not in pred_cats or a["sentiment"] == "negative":
                pred_cats[a["category"]] = a["sentiment"]

        g_set = set(gold_cats.keys())
        p_set = set(pred_cats.keys())

        matched = g_set & p_set
        missed = g_set - p_set
        extra = p_set - g_set

        tp += len(matched)
        fn += len(missed)
        fp += len(extra)

        for c in matched:
            per_cat[c]["tp"] += 1
            pol_total += 1
            if gold_cats[c] == pred_cats[c]:
                pol_correct += 1
        for c in missed:
            per_cat[c]["fn"] += 1
        for c in extra:
            per_cat[c]["fp"] += 1

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    micro_f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    polarity_acc = pol_correct / pol_total if pol_total else 0.0

    cat_breakdown = {}
    for c, counts in sorted(per_cat.items()):
        c_tp, c_fp, c_fn = counts["tp"], counts["fp"], counts["fn"]
        c_p = c_tp / (c_tp + c_fp) if (c_tp + c_fp) else 0.0
        c_r = c_tp / (c_tp + c_fn) if (c_tp + c_fn) else 0.0
        c_f1 = (2 * c_p * c_r / (c_p + c_r)) if (c_p + c_r) else 0.0
        cat_breakdown[c] = {
            "tp": c_tp,
            "fp": c_fp,
            "fn": c_fn,
            "precision": round(c_p, 4),
            "recall": round(c_r, 4),
            "f1": round(c_f1, 4),
        }

    return {
        "protocol": "SemEval-2016 Task 5 (Pontiki et al., 2016)",
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "status": "verified" if annotated_count > 0 else "pending_gold_labels",
        "gold_sample_size": annotated_count,
        "category_detection": {
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "micro_f1": round(micro_f1, 4),
        },
        "polarity_classification": {
            "correct": pol_correct,
            "total_matched": pol_total,
            "accuracy": round(polarity_acc, 4),
        },
        "per_category": cat_breakdown,
    }


def main() -> None:
    if not GOLD_PATH.exists():
        print(f"[INFO] {GOLD_PATH.name} not found yet. Writing pending metrics placeholder.")
        placeholder = {
            "protocol": "SemEval-2016 Task 5 (Pontiki et al., 2016)",
            "evaluated_at": datetime.now(timezone.utc).isoformat(),
            "status": "pending_gold_labels",
            "gold_sample_size": 0,
            "note": "66 tabakalı örnek data/gold_labels_todo.json dosyasında hazır. Etiketlenip data/gold_labels.json olarak kaydedildiğinde gerçek micro-F1 ve Accuracy otomatik hesaplanır.",
            "category_detection": {"tp": 0, "fp": 0, "fn": 0, "precision": None, "recall": None, "micro_f1": None},
            "polarity_classification": {"correct": 0, "total_matched": 0, "accuracy": None},
            "per_category": {},
        }
        METRICS_OUT.write_text(json.dumps(placeholder, ensure_ascii=False, indent=2), encoding="utf-8")
        return

    metrics = evaluate(GOLD_PATH, PRED_PATH)
    METRICS_OUT.write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] SemEval-2016 Evaluation (n={metrics['gold_sample_size']}):")
    print(f"  Category Micro-F1 : {metrics['category_detection']['micro_f1']}")
    print(f"  Polarity Accuracy : {metrics['polarity_classification']['accuracy']}")


if __name__ == "__main__":
    main()
