#!/usr/bin/env python3
"""Build the sample shelf the site serves.

Writes public/data/silicon_valley_latest.json from pipeline/catalog_seed.json.
Waits follow the same formula as pipeline/build_metrics.sql and the footer:

    Libby    weeks = (holds / copies) * 14 / 7
    Physical weeks = (holds / copies) * 21 / 7

The file is labeled sample data. It is not a live catalog pull.
Run from the repository root: python pipeline/generate_sample.py
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = ROOT / "pipeline" / "catalog_seed.json"
OUT_PATH = ROOT / "public" / "data" / "silicon_valley_latest.json"

LAST_SHELVED = "2026-12-11"

LIBRARIES = [
    {
        "id": "palo-alto",
        "name": "Palo Alto",
        "short_name": "Palo Alto",
        "tab_label": "Palo Alto",
        "bibliocommons_host": "paloalto.bibliocommons.com",
        "libby_key": "ncdl",
        "libby_footnote": (
            "Palo Alto shares Libby with the Northern California Digital Library; "
            "switch to Physical Books for Palo Alto's local shelves only."
        ),
    },
    {
        "id": "santa-clara",
        "name": "Santa Clara County",
        "short_name": "Santa Clara",
        "tab_label": "Santa Clara Co.",
        "bibliocommons_host": "sccl.bibliocommons.com",
        "libby_key": "santaclara",
        "libby_footnote": None,
    },
    {
        "id": "san-jose",
        "name": "San José",
        "short_name": "San José",
        "tab_label": "San José",
        "bibliocommons_host": "sjpl.bibliocommons.com",
        "libby_key": "sanjose",
        "libby_footnote": None,
    },
    {
        "id": "sunnyvale",
        "name": "Sunnyvale",
        "short_name": "Sunnyvale",
        "tab_label": "Sunnyvale",
        "bibliocommons_host": "sunnyvale.bibliocommons.com",
        "libby_key": "sunnyvale",
        "libby_footnote": None,
    },
    {
        "id": "menlo-park",
        "name": "Menlo Park / Peninsula",
        "short_name": "Menlo Park",
        "tab_label": "Menlo Park",
        "bibliocommons_host": "menlopark.bibliocommons.com",
        "libby_key": "pls",
        "libby_footnote": None,
    },
]

# Collection size and local appetite. Libby scale is the consortium, not the building.
SCALE = {
    "palo-alto": {"libby": 1.15, "physical": 0.62, "demand": 1.12},
    "santa-clara": {"libby": 1.8, "physical": 2.35, "demand": 1.32},
    "san-jose": {"libby": 1.5, "physical": 1.95, "demand": 1.48},
    "sunnyvale": {"libby": 0.68, "physical": 0.5, "demand": 1.02},
    "menlo-park": {"libby": 0.82, "physical": 0.46, "demand": 0.92},
}

TASTE = {
    "palo-alto": {
        "Literary": 1.28, "Technology": 1.48, "Science": 1.22, "Fantasy": 0.72,
        "Essays": 1.16, "Memoir": 1.12, "Speculative": 1.18, "Thriller": 0.86,
        "Historical": 1.02,
    },
    "santa-clara": {
        "Literary": 0.94, "Technology": 1.02, "Science": 1.0, "Fantasy": 1.22,
        "Essays": 0.9, "Memoir": 1.06, "Speculative": 1.16, "Thriller": 1.14,
        "Historical": 1.12,
    },
    "san-jose": {
        "Literary": 0.84, "Technology": 0.96, "Science": 0.94, "Fantasy": 1.46,
        "Essays": 0.82, "Memoir": 1.1, "Speculative": 1.2, "Thriller": 1.32,
        "Historical": 1.26,
    },
    "sunnyvale": {
        "Literary": 0.78, "Technology": 1.72, "Science": 1.38, "Fantasy": 0.84,
        "Essays": 0.9, "Memoir": 0.86, "Speculative": 1.24, "Thriller": 0.9,
        "Historical": 0.84,
    },
    "menlo-park": {
        "Literary": 1.55, "Technology": 0.88, "Science": 1.06, "Fantasy": 0.64,
        "Essays": 1.42, "Memoir": 1.26, "Speculative": 1.02, "Thriller": 0.8,
        "Historical": 1.16,
    },
}

FORMATS = (
    "libby_ebook",
    "libby_audiobook",
    "physical_hardcover",
    "physical_paperback",
)

# (library, title id, format) -> (copies, holds). Applied after the model
# so each reading room has a long line and a fought-over single copy.
OVERRIDES = {
    ("palo-alto", "chip-war", "libby_audiobook"): (4, 72),
    ("palo-alto", "co-intelligence", "libby_ebook"): (1, 13),
    ("palo-alto", "james", "physical_hardcover"): (4, 36),
    ("palo-alto", "sweetgrass", "physical_hardcover"): (1, 8),
    ("san-jose", "fourth-wing", "libby_audiobook"): (8, 112),
    ("san-jose", "iron-flame", "libby_ebook"): (1, 12),
    ("san-jose", "fourth-wing", "physical_hardcover"): (8, 64),
    ("san-jose", "the-women", "physical_hardcover"): (1, 7),
    ("sunnyvale", "chip-war", "libby_ebook"): (3, 51),
    ("sunnyvale", "co-intelligence", "libby_audiobook"): (1, 11),
    ("sunnyvale", "chip-war", "physical_hardcover"): (3, 24),
    ("sunnyvale", "atomic-habits", "physical_hardcover"): (1, 7),
    ("menlo-park", "intermezzo", "libby_ebook"): (5, 70),
    ("menlo-park", "martyr", "libby_audiobook"): (1, 10),
    ("menlo-park", "intermezzo", "physical_hardcover"): (2, 18),
    ("menlo-park", "north-woods", "physical_hardcover"): (1, 8),
    ("santa-clara", "hail-mary", "libby_audiobook"): (6, 78),
    ("santa-clara", "god-of-the-woods", "libby_ebook"): (1, 11),
    ("santa-clara", "the-women", "physical_hardcover"): (9, 63),
    ("santa-clara", "lessons", "physical_hardcover"): (1, 6),
}


def round1(value: float) -> float:
    """Half-up to one decimal, matching Math.round for positive numbers."""
    return math.floor(value * 10 + 0.5) / 10


def est_wait_weeks(holds: int, copies: int, fmt: str) -> float:
    days = 14 if fmt.startswith("libby") else 21
    return round1((holds / copies) * days / 7)


def slug(text: str) -> str:
    out = []
    for ch in text.lower():
        if ch.isalnum():
            out.append(ch)
        elif ch in " -_'":
            out.append("-")
    slug_text = "".join(out)
    while "--" in slug_text:
        slug_text = slug_text.replace("--", "-")
    return slug_text.strip("-")


def sparkline(final: int, ago: int, seed: int) -> list[int]:
    rng = random.Random(seed)

    def path(start: int, end: int, count: int) -> list[int]:
        points = []
        for i in range(count):
            t = i / (count - 1)
            base = start + (end - start) * t
            if i == 0:
                points.append(int(start))
            elif i == count - 1:
                points.append(int(end))
            else:
                points.append(max(0, int(round(base + rng.randint(-2, 2)))))
        points[0] = int(start)
        points[-1] = int(end)
        return points

    origin = max(0, ago - abs(final - ago) // 2 - rng.randint(0, 3))
    series = path(origin, ago, 7) + path(ago, final, 8)[1:]
    series[6] = int(ago)
    series[13] = int(final)
    return [max(0, n) for n in series[:6]] + [int(ago)] + [max(0, n) for n in series[7:13]] + [int(final)]


def model_counts(book: dict, library_id: str, fmt: str, rng: random.Random) -> tuple[int, int]:
    scale = SCALE[library_id]
    taste = TASTE[library_id].get(book["mood"], 1.0)
    heat = book["heat"]
    jitter = rng.uniform(0.94, 1.06)
    if fmt.startswith("libby"):
        base_copies = 10 if fmt == "libby_ebook" else 6
        copies = max(2, int(round(base_copies * scale["libby"])))
        hpc = 1.6 + heat * 0.5 * taste * (scale["demand"] / scale["libby"]) * jitter
        if fmt == "libby_audiobook":
            hpc *= 1.14
            copies = max(2, int(round(copies * 0.62)))
        cap = 15 if fmt == "libby_audiobook" else 12
        hpc = min(max(hpc, 1.8), cap)
    else:
        base_copies = 5 if fmt == "physical_hardcover" else 4
        copies = max(1, int(round(base_copies * scale["physical"])))
        hpc = 0.55 + heat * 0.16 * taste * (scale["demand"] / max(scale["physical"], 0.35)) * jitter
        if fmt == "physical_paperback":
            hpc *= 0.72
            copies = max(1, int(round(copies * 0.9)))
        hpc = min(max(hpc, 0.7), 6.2)
    holds = max(1, int(round(copies * hpc)))
    return copies, holds


def pace_delta(pace: str, holds: int, rng: random.Random) -> int:
    if pace == "surge":
        frac = rng.uniform(0.18, 0.36)
        return max(8, int(round(holds * frac)))
    if pace == "cool":
        frac = rng.uniform(0.08, 0.2)
        return -max(4, int(round(holds * frac)))
    return rng.randint(-3, 5)


def build() -> dict:
    seed = json.loads(SEED_PATH.read_text())
    rng = random.Random(20261211)
    lib_name = {lib["id"]: lib["short_name"] for lib in LIBRARIES}
    listings: dict[tuple[str, str, str], dict] = {}

    for book in seed["popular"]:
        for library in LIBRARIES:
            for fmt in FORMATS:
                key = (library["id"], book["id"], fmt)
                if key in OVERRIDES:
                    copies, holds = OVERRIDES[key]
                else:
                    copies, holds = model_counts(book, library["id"], fmt, rng)
                delta = pace_delta(book["pace"], holds, rng)
                if holds + (-delta if delta < 0 else 0) < 0:
                    delta = -holds
                if delta >= holds:
                    delta = max(1, holds - 1)
                ago = holds - delta
                series = sparkline(holds, ago, rng.randint(1, 10_000_000))
                wait = est_wait_weeks(holds, copies, fmt)
                prev = est_wait_weeks(ago, copies, fmt) if ago else 0.0
                listings[key] = {
                    "library_id": library["id"],
                    "format": fmt,
                    "copies_owned": copies,
                    "active_holds": holds,
                    "holds_per_copy": round1(holds / copies),
                    "est_wait_weeks": wait,
                    "holds_7d_ago": ago,
                    "holds_delta_7d": holds - ago,
                    "wait_delta_weeks_7d": round1(wait - prev),
                    "sparkline_14d": series,
                }

    lonely_titles = []
    formats_cycle = (
        "libby_ebook",
        "physical_paperback",
        "physical_hardcover",
        "libby_ebook",
        "libby_audiobook",
    )
    for index, book in enumerate(seed["lonely"]):
        library = LIBRARIES[index // 15]
        fmt = formats_cycle[index % len(formats_cycle)]
        title_id = "lonely-" + slug(book["title"])
        just_in = index % 3 == 0
        ago = 0 if just_in else 1
        holds = 1
        series = sparkline(holds, ago, 50_000 + index)
        if not just_in:
            series = [1] * 14
        wait = est_wait_weeks(holds, 1, fmt)
        prev = est_wait_weeks(ago, 1, fmt) if ago else 0.0
        listing = {
            "library_id": library["id"],
            "format": fmt,
            "copies_owned": 1,
            "active_holds": 1,
            "holds_per_copy": 1.0,
            "est_wait_weeks": wait,
            "holds_7d_ago": ago,
            "holds_delta_7d": holds - ago,
            "wait_delta_weeks_7d": round1(wait - prev),
            "sparkline_14d": series,
        }
        lonely_titles.append({
            "id": title_id,
            "title": book["title"],
            "author": book["author"],
            "genre": book["genre"],
            "mood": book["mood"],
            "isbn": book["isbn"],
            "spike_note": None,
            "lonely": True,
            "listings": [listing],
        })

    # Cross-city gaps for popular listings. Lonely titles exist in one city.
    by_title_fmt: dict[tuple[str, str], list[tuple[str, dict]]] = {}
    for (library_id, title_id, fmt), listing in listings.items():
        by_title_fmt.setdefault((title_id, fmt), []).append((library_id, listing))
    for group in by_title_fmt.values():
        for library_id, listing in group:
            others = [(other_id, other) for other_id, other in group if other_id != library_id]
            if not others:
                listing["best_other_library_id"] = None
                listing["best_other_library_name"] = None
                listing["best_other_wait_weeks"] = None
                listing["wait_gap_weeks"] = None
                continue
            best_id, best = min(others, key=lambda pair: pair[1]["est_wait_weeks"])
            listing["best_other_library_id"] = best_id
            listing["best_other_library_name"] = lib_name[best_id]
            listing["best_other_wait_weeks"] = best["est_wait_weeks"]
            listing["wait_gap_weeks"] = round1(listing["est_wait_weeks"] - best["est_wait_weeks"])

    for title in lonely_titles:
        listing = title["listings"][0]
        listing["best_other_library_id"] = None
        listing["best_other_library_name"] = None
        listing["best_other_wait_weeks"] = None
        listing["wait_gap_weeks"] = None

    titles = []
    for book in seed["popular"]:
        book_listings = []
        for library in LIBRARIES:
            for fmt in FORMATS:
                book_listings.append(listings[(library["id"], book["id"], fmt)])
        titles.append({
            "id": book["id"],
            "title": book["title"],
            "author": book["author"],
            "genre": book["genre"],
            "mood": book["mood"],
            "isbn": book["isbn"],
            "spike_note": book["spike"],
            "lonely": False,
            "listings": book_listings,
        })
    titles.extend(lonely_titles)

    return {
        "schema_version": 1,
        "generated_at": LAST_SHELVED,
        "sample": True,
        "last_shelved": LAST_SHELVED,
        "sample_note": "Sample shelf composed for this edition, not a live pull from the circulation desk.",
        "wait_formula": {
            "libby_days": 14,
            "physical_days": 21,
            "note": "Libby est. wait = (holds / copies) * 14 days; Physical = (holds / copies) * 21 days.",
        },
        "libraries": LIBRARIES,
        "titles": titles,
    }


def check(shelf: dict) -> None:
    popular = [t for t in shelf["titles"] if not t["lonely"]]
    lonely = [t for t in shelf["titles"] if t["lonely"]]
    assert len(popular) >= 25
    assert len(lonely) == 75
    per_lib = {lib["id"]: 0 for lib in LIBRARIES}
    for title in lonely:
        assert len(title["listings"]) == 1
        listing = title["listings"][0]
        assert listing["copies_owned"] == 1 and listing["active_holds"] == 1
        per_lib[listing["library_id"]] += 1
    assert all(n == 15 for n in per_lib.values()), per_lib

    for title in popular:
        libs = {listing["library_id"] for listing in title["listings"]}
        fmts = {listing["format"] for listing in title["listings"]}
        assert libs == {lib["id"] for lib in LIBRARIES}
        assert fmts == set(FORMATS)

    for title in shelf["titles"]:
        for listing in title["listings"]:
            fmt = listing["format"]
            copies = listing["copies_owned"]
            holds = listing["active_holds"]
            ago = listing["holds_7d_ago"]
            assert est_wait_weeks(holds, copies, fmt) == listing["est_wait_weeks"]
            prev = est_wait_weeks(ago, copies, fmt) if ago else 0.0
            assert listing["wait_delta_weeks_7d"] == round1(listing["est_wait_weeks"] - prev)
            assert listing["holds_delta_7d"] == holds - ago
            assert len(listing["sparkline_14d"]) == 14
            assert listing["sparkline_14d"][13] == holds
            assert listing["sparkline_14d"][6] == ago
            assert listing["holds_per_copy"] == round1(holds / copies)

    for library in LIBRARIES:
        lib_id = library["id"]
        rows = [
            (title, listing)
            for title in shelf["titles"]
            for listing in title["listings"]
            if listing["library_id"] == lib_id and not title["lonely"]
        ]
        longest = max(listing["est_wait_weeks"] for _, listing in rows)
        assert longest >= 20, (library["id"], longest)
        singles = [listing for _, listing in rows if listing["copies_owned"] == 1]
        assert singles, library["id"]
        assert any(listing["format"].startswith("libby") for listing in singles)
        assert any(listing["format"].startswith("physical") for listing in singles)
        fought = max(singles, key=lambda listing: listing["holds_per_copy"])
        longest_row = max(rows, key=lambda pair: pair[1]["est_wait_weeks"])
        assert fought is not longest_row[1]


def main() -> None:
    shelf = build()
    check(shelf)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(shelf, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")
    print(f"titles {len(shelf['titles'])}")


if __name__ == "__main__":
    main()
