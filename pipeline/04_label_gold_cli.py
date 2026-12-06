#!/usr/bin/env python3
"""
Fast terminal helper for manually annotating the 66 stratified gold-label reviews
(SemEval-2016 Task 5 ground truth -> data/gold_labels.json).

Usage:
  python3 scripts/label_gold_cli.py
Saves progress after every single review so you can stop and resume anytime.
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TODO_PATH = ROOT / "data" / "04_validation" / "gold_labels_todo.json"
GOLD_PATH = ROOT / "data" / "04_validation" / "gold_labels.json"

CATS = [
    ("1", "Siparis_Dogrulugu_Eksik", "Sipariş Doğruluğu & Eksik"),
    ("2", "Sicaklik_Tazelik_Paketleme", "Sıcaklık, Tazelik & Paket"),
    ("3", "Urun_Lezzet_Hijyen", "Ürün Lezzeti & Hijyen"),
    ("4", "Teslimat_Hizi_Kurye", "Teslimat Hızı & Kurye"),
    ("5", "Fiyat_Porsiyon_Deger", "Fiyat, Porsiyon & Değer"),
    ("6", "Platform_Destek_Iade", "Platform, Destek & İade"),
    ("7", "Belirsiz", "Belirsiz / Genel"),
]
CAT_MAP = {k: name for k, name, _ in CATS}
SENT_MAP = {"-": "negative", "+": "positive", "0": "neutral", "n": "negative", "p": "positive"}


def main() -> None:
    src = GOLD_PATH if GOLD_PATH.exists() else TODO_PATH
    data = json.loads(src.read_text(encoding="utf-8"))
    items = data["items"]

    done_count = sum(1 for x in items if x.get("gold_aspects"))
    print(f"=== SemEval-2016 Gold Etiketleme ({done_count}/{len(items)} tamamlandı) ===")
    print("Kategoriler:")
    for k, _, label in CATS:
        print(f"  {k}: {label}")
    print("Format örneği: '1- 2-' (Sipariş olumsuz + Sıcaklık olumsuz), '4+' (Teslimat olumlu), '70' (Belirsiz nötr)")
    print("Çıkmak için 'q', atlamak için 's' yazın.\n")

    for idx, item in enumerate(items, start=1):
        if item.get("gold_aspects"):
            continue
        print("-" * 72)
        print(f"[{idx}/{len(items)}] {item['review_id']} | {item['branch_name']} | {item['platform']} | {item['date']} | {item['rating']}★")
        print(f"METİN: {item['text']}")
        while True:
            raw = input("Etiket(ler) [örn: 1- 2- | s=atla | q=kaydet&çık]: ").strip().lower()
            if raw == "q":
                GOLD_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                print(f"\nİlerleme kaydedildi -> {GOLD_PATH}")
                return
            if raw == "s":
                break
            tokens = raw.split()
            parsed = []
            ok = bool(tokens)
            for tok in tokens:
                if len(tok) != 2 or tok[0] not in CAT_MAP or tok[1] not in SENT_MAP:
                    ok = False
                    break
                parsed.append({"category": CAT_MAP[tok[0]], "sentiment": SENT_MAP[tok[1]]})
            if not ok:
                print("Hatalı format! Örnek: '1-' veya '1- 2- 4+'")
                continue
            item["gold_aspects"] = parsed
            GOLD_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            break

    print("\nTüm etiketleme tamamlandı! SemEval-2016 metrikleri ve KDS paketi güncelleniyor...")
    subprocess.run([sys.executable, str(ROOT / "pipeline" / "05_evaluate_absa.py")], check=True)
    subprocess.run([sys.executable, str(ROOT / "pipeline" / "06_build_analytics.py")], check=True)


if __name__ == "__main__":
    main()
