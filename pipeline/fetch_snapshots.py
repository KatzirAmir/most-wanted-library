#!/usr/bin/env python3
"""Fetch one polite daily snapshot of Libby and physical holds.

Usage (from the repository root):

    python pipeline/fetch_snapshots.py

Writes data/snapshots/YYYY-MM-DD.json using the America/Los_Angeles date.
The file is the raw-enough input for pipeline/build_metrics.sql.

What it calls, slowly:
  * Libby / OverDrive public search
    https://thunder.api.overdrive.com/v2/libraries/{key}/media
    Items include ownedCopies and holdsCount. No token.
  * Each library's public BiblioCommons search page. Copy counts and any
    published hold queue are read from the page's embedded catalog JSON.
    Availability is not guessed from a logged-in account.

Politeness: one request at a time, 1.5 seconds apart, a named user agent,
short timeouts, and a hard cap of two physical search pages plus one Libby
page per library. Run it once a day, not in a loop. There are no secrets.

If a BiblioCommons catalog does not publish the waitlist length, copies
currently checked out are stored as active_holds with
holds_basis = "checked_out_lower_bound". A real queue uses holds_basis = "queue".
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "data" / "snapshots"
USER_AGENT = (
    "MostWantedLibrary/1.0 "
    "(Silicon Valley shelf study; +https://github.com/KatzirAmir/most-wanted-library)"
)
PAUSE_SECONDS = 1.5
TIMEOUT = 25
LIBBY_PAGE = 40

LIBRARIES = [
    {
        "library_id": "palo-alto",
        "name": "Palo Alto",
        "libby_key": "ncdl",
        "bibliocommons_host": "paloalto.bibliocommons.com",
    },
    {
        "library_id": "santa-clara",
        "name": "Santa Clara County",
        "libby_key": "santaclara",
        "bibliocommons_host": "sccl.bibliocommons.com",
    },
    {
        "library_id": "san-jose",
        "name": "San José",
        "libby_key": "sanjose",
        "bibliocommons_host": "sjpl.bibliocommons.com",
    },
    {
        "library_id": "sunnyvale",
        "name": "Sunnyvale",
        "libby_key": "sunnyvale",
        "bibliocommons_host": "sunnyvale.bibliocommons.com",
    },
    {
        "library_id": "menlo-park",
        "name": "Menlo Park / Peninsula",
        "libby_key": "pls",
        "bibliocommons_host": "menlopark.bibliocommons.com",
    },
]

HOLD_KEYS = ("holdCount", "holdsCount", "numberOfHolds", "requestCount", "pendingHolds")


class FetchError(Exception):
    pass


def pause() -> None:
    time.sleep(PAUSE_SECONDS)


def get(url: str) -> tuple[int, bytes]:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html"},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as exc:
        body = exc.read()
        raise FetchError(f"HTTP {exc.code} for {url}: {body[:180]!r}") from exc
    except urllib.error.URLError as exc:
        raise FetchError(f"network error for {url}: {exc.reason}") from exc


def shelf_date(explicit: str | None) -> str:
    if explicit:
        return explicit
    return datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat()


def flip_author(name: str) -> str:
    name = re.sub(r"\s+", " ", name).strip()
    if "," in name:
        last, first = name.split(",", 1)
        return f"{first.strip()} {last.strip()}".strip()
    return name


def authors_of(raw) -> str:
    if isinstance(raw, list):
        names = [flip_author(str(item)) for item in raw if item]
        return " and ".join(names)
    if isinstance(raw, str):
        return flip_author(raw)
    return ""


def isbn13(values) -> str | None:
    for value in values or []:
        digits = re.sub(r"[^0-9Xx]", "", str(value))
        if len(digits) == 13 and digits.startswith(("978", "979")):
            return digits
    return None


def mood_from(subjects: list[str], genre: str) -> str:
    blob = " ".join(subjects).lower()
    table = (
        ("fantasy", "Fantasy"),
        ("science fiction", "Speculative"),
        ("thriller", "Thriller"),
        ("mystery", "Thriller"),
        ("romance", "Historical"),
        ("histor", "Historical"),
        ("biograph", "Memoir"),
        ("memoir", "Memoir"),
        ("technolog", "Technology"),
        ("computer", "Technology"),
        ("business", "Technology"),
        ("science", "Science"),
        ("essay", "Essays"),
        ("philosoph", "Essays"),
    )
    for needle, mood in table:
        if needle in blob:
            return mood
    return "Essays" if genre == "Nonfiction" else "Literary"


def genre_from(subjects: list[str], content_type: str | None) -> str:
    if content_type and "NONFICTION" in content_type.upper():
        return "Nonfiction"
    if content_type and "FICTION" in content_type.upper():
        return "Fiction"
    blob = " ".join(subjects).lower()
    if "fiction" in blob:
        return "Fiction"
    nonfiction_hints = ("biography", "history", "science", "business", "technology", "self-help", "social")
    if any(hint in blob for hint in nonfiction_hints):
        return "Nonfiction"
    return "Fiction"


def libby_url(key: str) -> str:
    query = urllib.parse.urlencode({
        "perPage": str(LIBBY_PAGE),
        "page": "1",
        "sort": "mostpopular",
        "format": "ebook-overdrive,audiobook-overdrive",
    })
    return f"https://thunder.api.overdrive.com/v2/libraries/{key}/media?{query}"


def parse_libby(payload: dict) -> list[dict]:
    items = []
    for raw in payload.get("items") or []:
        kind = (raw.get("type") or {}).get("id")
        if kind == "ebook":
            fmt = "libby_ebook"
        elif kind == "audiobook":
            fmt = "libby_audiobook"
        else:
            continue
        copies = int(raw.get("ownedCopies") or 0)
        holds = raw.get("holdsCount")
        if copies <= 0 or holds is None or int(holds) <= 0:
            continue
        isbns = []
        for fmt_obj in raw.get("formats") or []:
            if fmt_obj.get("isbn"):
                isbns.append(fmt_obj["isbn"])
            for ident in fmt_obj.get("identifiers") or []:
                if ident.get("type") == "ISBN" and ident.get("value"):
                    isbns.append(ident["value"])
        subjects = [s.get("name") for s in raw.get("subjects") or [] if isinstance(s, dict) and s.get("name")]
        genre = genre_from(subjects, None)
        creator = raw.get("firstCreatorName") or ""
        items.append({
            "source": "libby",
            "source_id": str(raw.get("id") or raw.get("reserveId") or ""),
            "title": (raw.get("title") or "").strip(),
            "author": creator.strip(),
            "isbn": isbn13(isbns),
            "format": fmt,
            "genre": genre,
            "mood": mood_from(subjects, genre),
            "copies_owned": copies,
            "active_holds": int(holds),
            "holds_basis": "queue",
        })
    return items


def slim_libby(payload: dict) -> dict:
    slim_items = []
    for raw in (payload.get("items") or [])[:LIBBY_PAGE]:
        slim_items.append({
            "id": raw.get("id"),
            "reserveId": raw.get("reserveId"),
            "title": raw.get("title"),
            "subtitle": raw.get("subtitle"),
            "firstCreatorName": raw.get("firstCreatorName"),
            "type": raw.get("type"),
            "ownedCopies": raw.get("ownedCopies"),
            "holdsCount": raw.get("holdsCount"),
            "availableCopies": raw.get("availableCopies"),
            "formats": [
                {"id": fmt.get("id"), "isbn": fmt.get("isbn")}
                for fmt in (raw.get("formats") or [])
            ],
            "subjects": [s.get("name") for s in (raw.get("subjects") or []) if isinstance(s, dict)],
        })
    return {
        "totalItems": payload.get("totalItems"),
        "sortOptions": payload.get("sortOptions"),
        "items": slim_items,
    }


def catalog_state(html: str) -> dict:
    for match in re.finditer(r"<script[^>]*>(.*?)</script>", html, re.S):
        body = match.group(1).strip()
        if body.startswith("{") and "catalogSearch" in body and len(body) > 5000:
            return json.loads(body)
    raise FetchError("BiblioCommons page did not include catalog JSON")


def explicit_holds(availability: dict) -> int | None:
    for key in HOLD_KEYS:
        value = availability.get(key)
        if isinstance(value, int) and value >= 0:
            return value
        if isinstance(value, str) and value.isdigit():
            return int(value)
    return None


def physical_binding(info: dict) -> str:
    blob = " ".join(
        str(info.get(key) or "")
        for key in ("edition", "format", "callNumber", "title", "subtitle")
    ).lower()
    if "paperback" in blob or "pbk" in blob or "softcover" in blob:
        return "physical_paperback"
    return "physical_hardcover"


def parse_physical(state: dict) -> tuple[list[dict], list[dict]]:
    bibs = (state.get("entities") or {}).get("bibs") or {}
    items = []
    raw_bibs = []
    for bib_id, bib in bibs.items():
        info = bib.get("briefInfo") or {}
        availability = bib.get("availability") or {}
        if info.get("format") not in (None, "BK"):
            continue
        if availability.get("bibType") not in (None, "PHYSICAL"):
            continue
        copies = int(availability.get("totalCopies") or 0)
        if copies <= 0:
            continue
        queue = explicit_holds(availability)
        if queue is None:
            available = int(availability.get("availableCopies") or 0)
            holds = max(0, copies - available)
            basis = "checked_out_lower_bound"
        else:
            holds = queue
            basis = "queue"
        if holds <= 0:
            continue
        subjects = list(info.get("genreForm") or []) + list(info.get("subjectHeadings") or [])
        genre = genre_from(subjects, info.get("contentType"))
        item = {
            "source": "physical",
            "source_id": str(bib_id),
            "title": (info.get("title") or "").strip(),
            "author": authors_of(info.get("authors")),
            "isbn": isbn13(info.get("isbns")),
            "format": physical_binding(info),
            "genre": genre,
            "mood": mood_from([str(s) for s in subjects], genre),
            "copies_owned": copies,
            "active_holds": int(holds),
            "holds_basis": basis,
        }
        if not item["title"]:
            continue
        items.append(item)
        raw_bibs.append({
            "id": bib_id,
            "briefInfo": {
                "title": info.get("title"),
                "authors": info.get("authors"),
                "format": info.get("format"),
                "edition": info.get("edition"),
                "isbns": info.get("isbns"),
                "contentType": info.get("contentType"),
                "publicationDate": info.get("publicationDate"),
            },
            "availability": availability,
        })
    return items, raw_bibs


def physical_url(host: str, page: int, broad: bool) -> str:
    if broad:
        query = "fiction"
        search_type = "smart"
    else:
        query = 'audience:"adult"'
        search_type = "bl"
    params = urllib.parse.urlencode({
        "query": query,
        "searchType": search_type,
        "sort": "MOST_POPULAR",
        "f_FORMAT": "BK",
        "page": str(page),
    })
    return f"https://{host}/v2/search?{params}"


def fetch_library(library: dict) -> dict:
    errors = []
    libby_items: list[dict] = []
    libby_raw = None
    libby_request = libby_url(library["libby_key"])
    try:
        status, body = get(libby_request)
        payload = json.loads(body.decode("utf-8", "replace"))
        libby_items = parse_libby(payload)
        libby_raw = {"http_status": status, "url": libby_request, "body": slim_libby(payload)}
    except (FetchError, json.JSONDecodeError, UnicodeError) as exc:
        errors.append(f"libby: {exc}")
    pause()

    physical_items: list[dict] = []
    physical_raw = []
    physical_requests = []
    for page in (1, 2):
        url = physical_url(library["bibliocommons_host"], page, broad=False)
        physical_requests.append(url)
        try:
            _status, body = get(url)
            state = catalog_state(body.decode("utf-8", "replace"))
            found, raw = parse_physical(state)
            physical_items.extend(found)
            physical_raw.extend(raw)
        except (FetchError, json.JSONDecodeError, UnicodeError) as exc:
            errors.append(f"physical page {page}: {exc}")
        pause()

    if len(physical_items) < 8:
        url = physical_url(library["bibliocommons_host"], 1, broad=True)
        physical_requests.append(url)
        try:
            _status, body = get(url)
            state = catalog_state(body.decode("utf-8", "replace"))
            found, raw = parse_physical(state)
            seen = {item["source_id"] for item in physical_items}
            for item, raw_bib in zip(found, raw):
                if item["source_id"] not in seen:
                    physical_items.append(item)
                    physical_raw.append(raw_bib)
        except (FetchError, json.JSONDecodeError, UnicodeError) as exc:
            errors.append(f"physical fallback: {exc}")
        pause()

    # One row per source id. A later page should not duplicate a bib.
    deduped = []
    seen_ids = set()
    for item in libby_items + physical_items:
        key = (item["source"], item["source_id"], item["format"])
        if key in seen_ids or not item["title"]:
            continue
        seen_ids.add(key)
        deduped.append(item)

    return {
        "library_id": library["library_id"],
        "name": library["name"],
        "libby_key": library["libby_key"],
        "bibliocommons_host": library["bibliocommons_host"],
        "items": deduped,
        "raw": {
            "libby": libby_raw,
            "physical_requests": physical_requests,
            "physical_bibs": physical_raw,
        },
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch one daily Libby and physical snapshot.")
    parser.add_argument("--date", help="YYYY-MM-DD. Defaults to today in America/Los_Angeles.")
    args = parser.parse_args()
    day = shelf_date(args.date)
    libraries = []
    for library in LIBRARIES:
        print(f"fetching {library['library_id']}", file=sys.stderr)
        libraries.append(fetch_library(library))
    item_count = sum(len(library["items"]) for library in libraries)
    snapshot = {
        "schema": "shelf-snapshot/1",
        "date": day,
        "fetched_at": datetime.now(ZoneInfo("America/Los_Angeles")).isoformat(),
        "user_agent": USER_AGENT,
        "libraries": libraries,
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{day}.json"
    path.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {path} ({item_count} items)", file=sys.stderr)
    if item_count == 0:
        print("no items saved; leaving the published shelf untouched", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
