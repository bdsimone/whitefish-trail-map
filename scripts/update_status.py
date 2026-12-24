#!/usr/bin/env python3
"""Read the resort's snow report and write site/status.json.

Uses only the standard library. If the page no longer looks the way this
script expects, it stops with an error and leaves the old file alone.
"""
import datetime, html, json, pathlib, re, sys, urllib.request

URL = "https://skiwhitefish.com/snowreport/"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "status.json"
KNOWN = ROOT / "scripts" / "known_trails.json"


def text(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def is_open(chunk):
    m = re.search(r'alt="([^"]*)"', chunk)
    if not m or m.group(1).lower() not in ("open", "closed"):
        return None
    return m.group(1).lower() == "open"


def parse(page):
    trails, lifts = {}, {}
    for section in page.split('<div class="wmr-lift-section">')[1:]:
        head, *rows = section.split('<div class="wmr-run-row">')
        name = re.search(r'(?s)<div class="wmr-accordion-header"[^>]*>(.*?)</div>', head)
        if name:
            lifts[text(name.group(1))] = is_open(head)
        for row in rows:
            run = re.search(r'(?s)wmr-run-name">(.*?)</p>', row)
            if run:
                trails[text(run.group(1))] = {"open": is_open(row), "groomed": "wmr-col-groomed" in row}
    return trails, lifts


def main():
    if len(sys.argv) > 1:
        page = pathlib.Path(sys.argv[1]).read_text(errors="replace")
    else:
        req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (compatible; trail-map-status)"})
        page = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
    trails, lifts = parse(page)
    known = set(json.loads(KNOWN.read_text()))
    matched = known & set(trails)
    if len(matched) < 60 or sum(t["open"] is None for t in trails.values()) > len(trails) / 2:
        sys.exit(f"The snow report page has changed: only {len(matched)} known trails could be read. Kept the old file.")
    day = re.search(r"(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,\s+[A-Z][a-z]+\.?\s+\d{1,2},\s+\d{4}", text(page))
    new = sorted(set(trails) - known)
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    data = {"checked": now.isoformat().replace("+00:00", "Z"), "report": day.group(0) if day else None,
            "source": URL, "trails": trails, "lifts": lifts, "new": new}
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(trails)} trails, {sum(bool(t['open']) for t in trails.values())} open, "
          f"{sum(t['groomed'] for t in trails.values())} groomed, {len(lifts)} lifts")
    (ROOT / "new_trails.txt").write_text("\n".join(new))


if __name__ == "__main__":
    main()
