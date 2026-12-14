"""Flip the Fern Hill status.

    python flip.py yes            # set YES (flooded), time = now
    python flip.py no             # set NO (dry), time = now
    python flip.py yes --at "2026-12-14 05:30"   # a specific Pacific time (also fixes a wrong time)
    python flip.py no --push      # also commit and push to GitHub (goes live in a minute or two)

It changes these together, so they never disagree:
  config.js   isFlooded and statusSince (the "Status last changed" time and day counts)
  index.html  the YES/NO and photo in the page, and the link preview (image + description)
Without --push it only edits the files here; nothing goes live.
Needs Python 3.9+ (and the tzdata package on Windows: pip install tzdata).
"""
import argparse
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
PACIFIC = ZoneInfo("America/Los_Angeles")
SITE = "https://isfernhillflooded.newsinthegrove.com/"

LOOK = {
    True: {
        "word": "YES (flooded)",
        "answer": "YES", "cls": "yes",
        "img": "status-flooded.jpg", "w": 1600, "h": 1019, "alt": "Fern Hill Road under floodwater",
        "description": "Yes. Fern Hill Road in Forest Grove is flooded. Live traffic cams, plus a driving game with exactly one way to win.",
        "preview": SITE + "social-yes.jpg",
    },
    False: {
        "word": "NO (dry)",
        "answer": "NO", "cls": "no",
        "img": "status-dry.jpg", "w": 1600, "h": 1205, "alt": "Fern Hill Road, dry",
        "description": "Not right now. Live traffic cams of Fern Hill Road in Forest Grove, plus a driving game with exactly one way to win.",
        "preview": SITE + "social-no.jpg",
    },
}


def fail(msg):
    print("FAILED: " + msg, file=sys.stderr)
    sys.exit(1)


def replace_once(text, pattern, repl, label):
    new, n = re.subn(pattern, repl, text, flags=re.S)
    if n != 1:
        fail(f"expected exactly one {label}, found {n}. Nothing was changed.")
    return new


def git(*cmd, capture=False):
    r = subprocess.run(["git", *cmd], cwd=ROOT, capture_output=capture, text=True)
    if r.returncode != 0:
        return None
    return r.stdout if capture else ""


def pacific_time(text):
    """Parse "YYYY-MM-DD HH:MM" as Pacific wall-clock time; refuse times that don't exist."""
    try:
        naive = datetime.strptime(text, "%Y-%m-%d %H:%M")
    except ValueError:
        fail('--at must look like "2026-12-14 05:30"')
    when = naive.replace(tzinfo=PACIFIC)
    # A spring-forward time like 02:30 doesn't exist; a round trip through UTC moves it.
    if when.astimezone(timezone.utc).astimezone(PACIFIC).replace(tzinfo=None) != naive:
        fail(f"{text} doesn't exist in Pacific time (the clocks skipped it). Nothing was changed.")
    if when > datetime.now(PACIFIC) + timedelta(minutes=10):
        fail(f"{text} is in the future. Nothing was changed.")
    return when


def build(flooded, stamp):
    """Return the new text of config.js and index.html. Writes nothing."""
    config = (ROOT / "config.js").read_text(encoding="utf-8")
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    m = LOOK[flooded]

    config = replace_once(config, r"isFlooded:\s*(true|false)", f"isFlooded: {'true' if flooded else 'false'}", "isFlooded line in config.js")
    config = replace_once(config, r'statusSince:\s*"[^"]*"', f'statusSince: "{stamp}"', "statusSince line in config.js")

    body = (
        "<!-- STATUS-BODY:START  flip.py rewrites this block. Don't edit it by hand. -->\n"
        f'            <h2 id="status-text" class="{m["cls"]}">{m["answer"]}</h2>\n'
        '            <div class="main-image-wrapper">\n'
        f'                <img id="status-image" src="{m["img"]}" alt="{m["alt"]}" width="{m["w"]}" height="{m["h"]}">\n'
        "            </div>\n"
        "            <!-- STATUS-BODY:END -->"
    )
    index = replace_once(index, r"<!-- STATUS-BODY:START.*?<!-- STATUS-BODY:END -->", lambda _: body, "STATUS-BODY block in index.html")

    meta = (
        "<!-- STATUS-META:START  flip.py rewrites this block. Don't edit it by hand. -->\n"
        f'    <meta name="description" content="{m["description"]}">\n'
        f'    <meta property="og:description" content="{m["description"]}">\n'
        f'    <meta property="og:image" content="{m["preview"]}">\n'
        f'    <meta name="twitter:description" content="{m["description"]}">\n'
        f'    <meta name="twitter:image" content="{m["preview"]}">\n'
        "    <!-- STATUS-META:END -->"
    )
    index = replace_once(index, r"<!-- STATUS-META:START.*?<!-- STATUS-META:END -->", lambda _: meta, "STATUS-META block in index.html")
    return config, index


def write_both(config, index):
    """Write both files to temp names first, then swap them in, so a failed write changes nothing."""
    pairs = [(ROOT / "config.js", config), (ROOT / "index.html", index)]
    temps = []
    try:
        for path, text in pairs:
            tmp = path.with_name(path.name + ".flip-tmp")
            eol = "\r\n" if b"\r\n" in path.read_bytes() else "\n"  # keep the file's own line endings
            tmp.write_text(text, encoding="utf-8", newline=eol)
            temps.append((tmp, path))
    except OSError as e:
        for tmp, _ in temps:
            tmp.unlink(missing_ok=True)
        fail(f"couldn't write the new files ({e}). Nothing was changed.")
    for tmp, path in temps:
        os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser(description="Flip the Fern Hill status.")
    ap.add_argument("status", choices=["yes", "no"])
    ap.add_argument("--at", help='Pacific time, "YYYY-MM-DD HH:MM" (default: now)')
    ap.add_argument("--push", action="store_true", help="commit and push to GitHub (goes live)")
    args = ap.parse_args()

    flooded = args.status == "yes"
    when = pacific_time(args.at) if args.at else datetime.now(PACIFIC).replace(second=0, microsecond=0)
    word = LOOK[flooded]["word"]
    pretty = when.strftime("%a %b %d, %Y %I:%M %p")

    if args.push:
        if (git("rev-parse", "--abbrev-ref", "HEAD", capture=True) or "").strip() != "main":
            fail("--push only runs on the main branch. Nothing was changed.")
        porcelain = git("status", "--porcelain", capture=True)
        if porcelain is None:
            fail("git status failed. Nothing was changed.")
        dirty = [line for line in porcelain.splitlines() if not line.startswith("??")]
        if dirty:
            fail("there are other changes here that aren't committed:\n  " + "\n  ".join(dirty) + "\nCommit or undo them first. Nothing was changed.")
        if git("pull", "--ff-only", "-q") is None:
            fail("git pull failed. Nothing was changed.")

    # Same answer again would reset the clock ("Dry since today") without anything changing.
    current = re.search(r"isFlooded:\s*(true|false)", (ROOT / "config.js").read_text(encoding="utf-8"))
    if current and (current.group(1) == "true") == flooded and not args.at:
        fail(f"the page already says {word}. To correct the time instead, add --at \"YYYY-MM-DD HH:MM\". Nothing was changed.")

    config, index = build(flooded, when.isoformat())
    write_both(config, index)
    print(f"Set {word} as of {pretty} Pacific.")

    if not args.push:
        print("Files changed here only. Nothing is live until it's pushed.")
        return
    if git("add", "config.js", "index.html") is None or git("commit", "-q", "-m", f"Status: {word} as of {pretty} Pacific", "--", "config.js", "index.html") is None:
        fail("the files are changed here but the commit failed. Check `git status`.")
    if git("push", "-q", "origin", "main") is None:
        fail("committed here, but the push to GitHub failed, so the site is NOT updated. "
             "Run `git pull --rebase` and then `git push`.")
    print("Pushed. GitHub Pages usually updates within a minute or two (browsers may hold the old page up to 10 minutes).")
    print("Facebook keeps its old preview until it re-reads the page: https://developers.facebook.com/tools/debug/ (Scrape Again).")


if __name__ == "__main__":
    main()
