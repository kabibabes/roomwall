#!/usr/bin/env python3
"""Build the demo: the real page with invented rooms, as plain files that any web host can serve.

Usage: python3 demo/build.py <new folder>
"""
import shutil
import sys
from pathlib import Path

if len(sys.argv) != 2 or sys.argv[1].startswith("-"):
    sys.exit(__doc__)
here, out = Path(__file__).resolve().parent, Path(sys.argv[1])
page = here.parent / "app" / "static"
ADDRESS = "https://kabibabes.github.io/roomwall/"
TITLE = "Roomwall demo: watch many Chaturbate rooms at once"
ABOUT = "Free self-hosted page that plays many live Chaturbate rooms on one screen. Try the demo with invented rooms, safe for work."


def swap(text: str, pairs: list) -> str:
    for old, new in pairs:
        if text.count(old) != 1:
            sys.exit(f"The page changed: {old!r} is there {text.count(old)} times. Correct demo/build.py.")
        text = text.replace(old, new)
    return text


shutil.copytree(page, out / "static", ignore=shutil.ignore_patterns("index.html"))      # stops if the folder exists
for name in ("art.js", "demo.js", "demo.css", "player.html"):
    shutil.copy(here / name, out / name)
shutil.copy(here.parent / "docs" / "browse.jpg", out / "browse.jpg")
shutil.copytree(here / "video-test", out / "video-test")

script = out / "static" / "app.js"
script.write_text(swap(script.read_text(), [
    ("`${loud ? SITE : SILENT_SITE}/embed/${encodeURIComponent(name)}/?${q}`", "`player.html?room=${encodeURIComponent(name)}&loud=${loud ? 1 : 0}`"),
    ("const SITE = 'https://chaturbate.com', SILENT_SITE = 'https://de.chaturbate.com';\n", ""),
    ("`${SITE}/${encodeURIComponent(r.name)}/`", "'https://github.com/kabibabes/roomwall'"),
    ("'Open the room page'", "'Get Roomwall on GitHub'"),
    ("'No sound? Press the speaker at the bottom left of the video.'", "'The demo has no sound. In Roomwall you hear this room.'"),
]))
html = (page / "index.html").read_text().replace('"/static/', '"static/')
(out / "index.html").write_text(swap(html, [
    ('data-categories="f,m,c,t"', 'data-categories="f,c"'),
    ("<title>Roomwall</title>\n", f"""<title>{TITLE}</title>
<meta name="description" content="{ABOUT}">
<link rel="canonical" href="{ADDRESS}">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{ABOUT}">
<meta property="og:image" content="{ADDRESS}browse.jpg">
<meta property="og:url" content="{ADDRESS}">
"""),
    ('<script type="module"', '<link rel="stylesheet" href="demo.css">\n<script defer src="art.js"></script>\n<script defer src="demo.js"></script>\n<script type="module"'),
    ('    <div class="marquee">', (here / "note.html").read_text() + '    <div class="marquee">'),
    ('    <p class="credit soft">Roomwall is free. <a href="https://github.com/kabibabes/roomwall" target="_blank" rel="noreferrer">Get Roomwall</a></p>\n', (here / "about.html").read_text()),
    ("<noscript>Roomwall needs JavaScript to list and play rooms.</noscript>", "<noscript>The demo needs JavaScript.</noscript>"),
]))
(out / ".nojekyll").touch()      # GitHub Pages then serves the files as they are
print(f"The demo is in {out}")
