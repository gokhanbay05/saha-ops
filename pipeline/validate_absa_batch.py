#!/usr/bin/env python3
"""
Strict validator for ABSA+XAI batch outputs (data/batches/out_XX.json).
Ensures:
1. 100% coverage of input review_ids (no missing, no duplicates).
2. Valid category and sentiment values from the SemEval-aligned 7-category schema.
3. Exact substring match (case-insensitive) of rationale_quote inside the original review text.
4. Zero forbidden fields (e.g., customer blame / attribution extracted from text).
"""

import json
import sys
from pathlib import Path

VALID_CATEGORIES = {
    "Siparis_Dogrulugu_Eksik",
    "Sicaklik_Tazelik_Paketleme",
    "Urun_Lezzet_Hijyen",
    "Teslimat_Hizi_Kurye",
    "Fiyat_Porsiyon_Deger",
    "Platform_Destek_Iade",
    "Belirsiz",
}

VALID_SENTIMENTS = {"negative", "positive", "neutral"}
VALID_SEVERITIES = {"low", "medium", "high"}
FORBIDDEN_KEYS = {
    "blame",
    "attribution",
    "customer_blame",
    "blame_target",
    "fault",
    "culprit",
}


def norm(s: str) -> str:
    return " ".join(s.lower().replace("İ", "i").replace("I", "ı").split())


def validate_pair(in_path: Path, out_path: Path) -> list[str]:
    errors: list[str] = []
    inputs = json.loads(in_path.read_text(encoding="utf-8"))
    outputs = json.loads(out_path.read_text(encoding="utf-8"))

    if not isinstance(outputs, list):
        return [f"{out_path.name}: root must be a JSON list"]

    in_map = {r["review_id"]: r for r in inputs}
    seen: set[str] = set()

    for idx, item in enumerate(outputs):
        if not isinstance(item, dict):
            errors.append(f"Item {idx}: not an object")
            continue

        # Check forbidden keys
        bad_keys = FORBIDDEN_KEYS.intersection(set(item.keys()))
        if bad_keys:
            errors.append(f"{item.get('review_id')}: forbidden keys {bad_keys}")

        rid = item.get("review_id")
        if rid not in in_map:
            errors.append(f"Item {idx}: unknown review_id {rid}")
            continue
        if rid in seen:
            errors.append(f"{rid}: duplicate review_id")
        seen.add(rid)

        orig_text = in_map[rid]["text"]
        norm_text = norm(orig_text)

        aspects = item.get("aspects")
        if not isinstance(aspects, list) or len(aspects) == 0:
            errors.append(f"{rid}: aspects must be a non-empty list")
            continue

        for a_idx, asp in enumerate(aspects):
            cat = asp.get("category")
            sent = asp.get("sentiment")
            quote = asp.get("rationale_quote", "")
            sub_issue = asp.get("sub_issue", "")
            if cat not in VALID_CATEGORIES:
                errors.append(f"{rid}[{a_idx}]: invalid category '{cat}'")
            if sent not in VALID_SENTIMENTS:
                errors.append(f"{rid}[{a_idx}]: invalid sentiment '{sent}'")
            if not isinstance(sub_issue, str) or not sub_issue.strip():
                errors.append(f"{rid}[{a_idx}]: missing sub_issue")
            if not isinstance(quote, str) or not quote.strip():
                errors.append(f"{rid}[{a_idx}]: empty rationale_quote")
            else:
                # Exact substring check (case & whitespace normalized)
                if norm(quote) not in norm_text and quote.strip() not in orig_text:
                    errors.append(
                        f"{rid}[{a_idx}]: rationale_quote '{quote}' NOT found verbatim in text '{orig_text[:80]}'"
                    )

        sev = item.get("severity_flag")
        if sev not in VALID_SEVERITIES:
            errors.append(f"{rid}: invalid severity_flag '{sev}'")

        prods = item.get("mentioned_products")
        if not isinstance(prods, list):
            errors.append(f"{rid}: mentioned_products must be a list")

    missing = sorted(set(in_map.keys()) - seen)
    if missing:
        errors.append(f"Missing {len(missing)} review_ids: {missing[:10]}")

    return errors


def main() -> None:
    if len(sys.argv) != 3:
        print("Usage: validate_absa_batch.py <in_XX.json> <out_XX.json>")
        sys.exit(2)
    in_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    errors = validate_pair(in_path, out_path)
    if errors:
        print(f"[FAIL] {out_path.name}: {len(errors)} errors")
        for e in errors[:25]:
            print("  -", e)
        sys.exit(1)
    else:
        data = json.loads(out_path.read_text(encoding="utf-8"))
        total_aspects = sum(len(x["aspects"]) for x in data)
        print(f"[OK] {out_path.name}: {len(data)} reviews, {total_aspects} aspects validated 100%.")


if __name__ == "__main__":
    main()
