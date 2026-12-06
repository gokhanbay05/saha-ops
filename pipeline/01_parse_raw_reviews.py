#!/usr/bin/env python3
"""
Ham platform yorumlarını (Yemeksepeti, Trendyol Yemek, Migros Yemek)
normalize edip KVKK'ya uygun biçimde (kullanıcı adı / PII olmadan)
`data/reviews_raw.csv` dosyasına dönüştürür.

Beklenen ham dosya adlandırması (`data/raw/` içinde):
  <sube>__<platform>.txt  (veya tek alt çizgi: <sube>_<platform>.txt)
  Örnek: cebeci__yemeksepeti.txt, cebeci__trendyol.txt, cebeci__migros.txt

Çıktı şeması (yalnızca 5 gerçek alan + review_id):
  review_id, branch_name, platform, date, rating, text
"""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "data" / "01_raw"
OUT_CSV = ROOT_DIR / "data" / "02_processed" / "reviews_clean.csv"

KNOWN_PLATFORMS = ("yemeksepeti", "trendyol", "migros", "getir", "google_maps")

TR_MONTHS = {
    "ocak": 1,
    "şubat": 2,
    "subat": 2,
    "mart": 3,
    "nisan": 4,
    "mayıs": 5,
    "mayis": 5,
    "haziran": 6,
    "temmuz": 7,
    "ağustos": 8,
    "agustos": 8,
    "eylül": 9,
    "eylul": 9,
    "ekim": 10,
    "kasım": 11,
    "kasim": 11,
    "aralık": 12,
    "aralik": 12,
}


def format_branch_name(slug: str) -> str:
    clean = re.sub(r"[_\-]+", " ", slug).strip()
    # Türkçe baş harf büyütme
    tr_upper = {"i": "İ", "ı": "I", "ğ": "Ğ", "ü": "Ü", "ş": "Ş", "ö": "Ö", "ç": "Ç"}
    words = []
    for w in clean.split():
        first = tr_upper.get(w[0].lower(), w[0].upper())
        words.append(first + w[1:].lower())
    return f"Burger King - {' '.join(words)}"


def detect_branch_and_platform(path: Path) -> tuple[str, str]:
    stem = path.stem.lower().strip()
    for plat in KNOWN_PLATFORMS:
        for sep in ("__", "_", "-"):
            suffix = f"{sep}{plat}"
            if stem.endswith(suffix):
                branch_slug = stem[: -len(suffix)].strip("_- ")
                return format_branch_name(branch_slug), plat
    raise ValueError(
        f"Dosya adından şube/platform çözülemedi: {path.name}. "
        f"Beklenen format: <sube>__<platform>.txt ({', '.join(KNOWN_PLATFORMS)})"
    )


def parse_turkish_date(raw_date: str, ref_date: date) -> str | None:
    s = raw_date.strip()
    if not s:
        return None

    # 1) DD-MM-YYYY veya DD.MM.YYYY
    m = re.match(r"^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$", s)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return date(year, month, day).isoformat()

    # 2) YYYY-MM-DD
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m:
        return s

    low = s.lower()
    if low == "bugün" or low == "bugun":
        return ref_date.isoformat()
    if low == "dün" or low == "dun":
        return (ref_date - timedelta(days=1)).isoformat()

    # 3) "2 Gün Önce", "1 Hafta Önce", "3 Ay Önce", "1 Yıl Önce"
    m = re.match(r"^(\d+)\s+(gün|gun|hafta|ay|yıl|yil)\s+(önce|once)$", low)
    if m:
        qty = int(m.group(1))
        unit = m.group(2)
        if unit in ("gün", "gun"):
            return (ref_date - timedelta(days=qty)).isoformat()
        if unit == "hafta":
            return (ref_date - timedelta(days=qty * 7)).isoformat()
        if unit == "ay":
            return (ref_date - timedelta(days=qty * 30)).isoformat()
        if unit in ("yıl", "yil"):
            return (ref_date - timedelta(days=qty * 365)).isoformat()

    # 4) "14 Kasım 2026"
    m = re.match(r"^(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})$", low)
    if m and m.group(2) in TR_MONTHS:
        day, month, year = int(m.group(1)), TR_MONTHS[m.group(2)], int(m.group(3))
        return date(year, month, day).isoformat()

    return None


def clean_text(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_yemeksepeti(content: str, ref_date: date) -> list[dict]:
    stripped = content.strip()
    records: list[dict] = []

    if stripped.startswith("["):
        items = json.loads(stripped)
        for item in items:
            iso_date = parse_turkish_date(str(item.get("date", "")), ref_date)
            text = clean_text(str(item.get("text", "")))
            rating = item.get("rating")
            if rating is not None:
                try:
                    rating = round(float(rating), 1)
                except (TypeError, ValueError):
                    rating = None
            if iso_date and text:
                records.append({"date": iso_date, "rating": rating, "text": text})
        return records

    # Düz metin yedeği (rating olmadan)
    lines = [ln.strip() for ln in content.splitlines()]
    i = 0
    while i < len(lines):
        iso_date = parse_turkish_date(lines[i], ref_date)
        if iso_date and i + 1 < len(lines):
            text_parts = []
            j = i + 1
            while j < len(lines):
                ln = lines[j]
                if ln == "Yararlı" or re.match(r"^\.\.\.", ln) or parse_turkish_date(ln, ref_date):
                    break
                if ln and not re.match(r"^\d+$", ln) and ln != "Deneyimli Yorumcu":
                    text_parts.append(ln)
                j += 1
            text = clean_text(" ".join(text_parts))
            if text:
                records.append({"date": iso_date, "rating": None, "text": text})
            i = j
        else:
            i += 1
    return records


def parse_trendyol(content: str, ref_date: date) -> list[dict]:
    lines = [ln.strip() for ln in content.splitlines()]
    records: list[dict] = []
    i = 0
    n = len(lines)

    while i < n:
        m_lez = re.match(r"^Lezzet\s*:\s*([1-5](?:[.,]\d+)?)$", lines[i])
        if not m_lez:
            i += 1
            continue

        lezzet = float(m_lez.group(1).replace(",", "."))
        servis = None
        teslimat = None
        j = i + 1

        if j < n:
            m_ser = re.match(r"^Servis\s*:\s*([1-5](?:[.,]\d+)?)$", lines[j])
            if m_ser:
                servis = float(m_ser.group(1).replace(",", "."))
                j += 1

        if j < n and lines[j].startswith("Teslimat"):
            m_tes_inline = re.match(r"^Teslimat\s*:\s*([1-5](?:[.,]\d+)?)$", lines[j])
            if m_tes_inline:
                teslimat = float(m_tes_inline.group(1).replace(",", "."))
                j += 1
            elif j + 1 < n and re.match(r"^[1-5](?:[.,]\d+)?$", lines[j + 1]):
                teslimat = float(lines[j + 1].replace(",", "."))
                j += 2
            else:
                j += 1

        # Tarih satırı
        iso_date = None
        if j < n:
            iso_date = parse_turkish_date(lines[j], ref_date)
            if iso_date:
                j += 1

        # Yorum metni: ilk boş satıra veya bir sonraki Lezzet: bloğuna kadar
        text_parts = []
        while j < n:
            ln = lines[j]
            if not ln:
                break
            if re.match(r"^Lezzet\s*:", ln) or ln == "Beğendi":
                break
            text_parts.append(ln)
            j += 1

        scores = [s for s in (lezzet, servis, teslimat) if s is not None]
        rating = round(sum(scores) / len(scores), 1) if scores else None
        text = clean_text(" ".join(text_parts))

        if iso_date and text:
            records.append({"date": iso_date, "rating": rating, "text": text})

        i = j

    return records


def parse_migros(content: str, ref_date: date) -> list[dict]:
    lines = [ln.strip() for ln in content.splitlines()]
    records: list[dict] = []
    n = len(lines)

    for i, ln in enumerate(lines):
        # Migros kesin tarih satırı: DD-MM-YYYY
        if not re.match(r"^\d{2}-\d{2}-\d{4}$", ln):
            continue
        iso_date = parse_turkish_date(ln, ref_date)
        if not iso_date:
            continue

        # Bir sonraki satır: Servis:  1,0 Lezzet:  1,0 Teslimat:  1,0
        rating = None
        if i + 1 < n:
            m_scores = re.findall(r"(?:Servis|Lezzet|Teslimat)\s*:\s*([1-5](?:[.,]\d+)?)", lines[i + 1])
            if m_scores:
                vals = [float(x.replace(",", ".")) for x in m_scores]
                rating = round(sum(vals) / len(vals), 1)

        # Önceki satırlar (maskeli kullanıcı satırına `...x....` kadar) yorum metnidir
        text_parts = []
        k = i - 1
        while k >= 0:
            prev = lines[k]
            if not prev:
                k -= 1
                continue
            if re.match(r"^\.{2,}", prev) or prev == "Yorumlar" or prev.startswith("Servis:"):
                break
            text_parts.append(prev)
            k -= 1
        text_parts.reverse()
        text = clean_text(" ".join(text_parts))

        if text:
            records.append({"date": iso_date, "rating": rating, "text": text})

    return records


def main() -> None:
    parser = argparse.ArgumentParser(description="Ham yorum dosyalarını data/reviews_raw.csv olarak birleştirir.")
    parser.add_argument(
        "--collection-date",
        default="2026-11-22",
        help="Göreceli tarihlerin ('2 Gün Önce' vb.) referans alınacağı tarih (YYYY-MM-DD).",
    )
    args = parser.parse_args()
    ref_date = datetime.strptime(args.collection_date, "%Y-%m-%d").date()

    raw_files = sorted(p for p in RAW_DIR.iterdir() if p.is_file() and p.suffix.lower() in (".txt", ".json"))
    if not raw_files:
        print(f"Uyarı: {RAW_DIR} içinde ham dosya bulunamadı.")
        return

    all_rows: list[dict] = []
    seen_keys: set[tuple[str, str, str, str]] = set()
    stats = defaultdict(lambda: {"count": 0, "min_date": "9999-99-99", "max_date": "0000-00-00", "ratings": []})

    for file_path in raw_files:
        branch_name, platform = detect_branch_and_platform(file_path)
        content = file_path.read_text(encoding="utf-8", errors="replace")

        if platform == "yemeksepeti":
            parsed = parse_yemeksepeti(content, ref_date)
        elif platform == "trendyol":
            parsed = parse_trendyol(content, ref_date)
        elif platform == "migros":
            parsed = parse_migros(content, ref_date)
        else:
            print(f"Atlandı (henüz parser tanımlı değil): {file_path.name}")
            continue

        added = 0
        for rec in parsed:
            dedup_key = (branch_name, platform, rec["date"], rec["text"].lower())
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            all_rows.append(
                {
                    "branch_name": branch_name,
                    "platform": platform,
                    "date": rec["date"],
                    "rating": "" if rec["rating"] is None else rec["rating"],
                    "text": rec["text"],
                }
            )
            st = stats[(branch_name, platform)]
            st["count"] += 1
            st["min_date"] = min(st["min_date"], rec["date"])
            st["max_date"] = max(st["max_date"], rec["date"])
            if rec["rating"] is not None:
                st["ratings"].append(rec["rating"])
            added += 1

        print(f"[OK] {file_path.name:28s} -> {branch_name} | {platform:11s} | {added} yorum")

    # Tarihe göre (yeniden eskiye), sonra şube ve platforma göre sırala
    all_rows.sort(key=lambda r: (r["date"], r["branch_name"], r["platform"]), reverse=True)

    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with OUT_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=["review_id", "branch_name", "platform", "date", "rating", "text"],
        )
        writer.writeheader()
        for idx, row in enumerate(all_rows, start=1):
            writer.writerow({"review_id": f"REV-{idx:04d}", **row})

    print("\n=== ÖZET ===")
    print(f"Toplam benzersiz yorum: {len(all_rows)} -> {OUT_CSV}")
    for (branch, plat), st in sorted(stats.items()):
        avg_r = f"{sum(st['ratings'])/len(st['ratings']):.2f}" if st["ratings"] else "N/A"
        print(f"  - {branch:26s} | {plat:11s} | n={st['count']:3d} | ort={avg_r} | {st['min_date']} .. {st['max_date']}")

    plat_counts = Counter(r["platform"] for r in all_rows)
    print("Platform dağılımı:", dict(plat_counts))


if __name__ == "__main__":
    main()
