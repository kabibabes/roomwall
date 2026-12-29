"""Roomwall: browse Chaturbate's live rooms and watch several on one page."""
import asyncio
import json
import logging
import os
import re
import time
from collections import Counter, deque
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import legacy
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

SITE = "https://chaturbate.com"
PAGE = 90


def setting(name: str, default: str) -> list[str]:
    """A comma list from the environment, in lower case. Spaces around the commas do not matter."""
    return [v.strip().lower() for v in os.environ.get(name, default).split(",") if v.strip()]


CATEGORIES = setting("CATEGORIES", "f,m,c,t")
if not CATEGORIES or not set(CATEGORIES) <= set("fmct"):
    raise SystemExit("CATEGORIES must be a comma list of f (female), m (male), c (couple) and t (trans).")
REGIONS = {"", "NA", "SA", "ER", "AS", "O"}
NAME = re.compile(r"[a-z0-9_]{1,60}")
TAG = re.compile(r"[\w-]{1,40}")
LIST_PATH = "/api/ts/roomlist/room-list/"
TAGS_PATH = "/api/ts/hashtags/tag-table-data/"
TAGS_TTL, TAGS_PAGES = 3600, 6      # the list of tags in use is asked for once an hour, 100 tags a page
PICKED_MAX = 4                      # tags in one search
LIST_TTL, STATUS_TTL, FAIL_TTL, STALE_MAX = 60, 45, 10, 600   # seconds
LISTS_MAX, STATES_MAX = 150, 1000   # answers kept: about 315 KB for a list and 21 KB for a room state
WAIT_MAX = 20                       # seconds a visitor waits for one answer, retry included
SENT_MAX = 300                      # requests to Chaturbate a minute, for all visitors together
QUEUE_MAX = 30                      # requests that may wait for their turn; more are refused at once
REFUSED = "Chaturbate did not answer. Try again in a minute."
BUSY = "Roomwall has too many visitors right now. Try again in a minute."
STATIC = Path(__file__).parent / "static"
PAGE_HTML = (STATIC / "index.html").read_text(encoding="utf-8").replace('data-categories="f,m,c,t"', f'data-categories="{",".join(CATEGORIES)}"')
HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' https://*.mmcdn.com; style-src 'self' 'unsafe-inline'; "
        "frame-src https://chaturbate.com https://*.chaturbate.com; object-src 'none'; base-uri 'none'; "
        "form-action 'none'; frame-ancestors 'none'"
    ),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache",
}

log = logging.getLogger("uvicorn.error")
cache: dict[tuple, tuple[float, dict]] = {}
failed: dict[tuple, float] = {}
sent: deque[float] = deque(maxlen=SENT_MAX)   # when the latest requests to Chaturbate began
locks: dict[tuple, asyncio.Lock] = {}
gate = asyncio.Semaphore(3)
tag_list = {"tags": [], "ask_at": 0.0, "lock": asyncio.Lock()}   # ask_at: when to ask for the tags again
waiting = 0


@asynccontextmanager
async def lifespan(app: FastAPI):
    # A missing setting stops the start, so a server meant to use a proxy never connects from its own address.
    proxy = os.environ.get("PROXY_URL", "").strip()
    if not proxy:
        raise RuntimeError("Set PROXY_URL to an HTTP proxy address, or to the word direct to connect without one.")
    if proxy.lower() != "direct" and not proxy.lower().startswith(("http://", "https://")):
        # The address can hold a password, so the message leaves it out.
        raise RuntimeError("PROXY_URL must be the word direct, or start with http:// or https://.")
    async with httpx.AsyncClient(
        base_url=SITE,
        proxy=None if proxy.lower() == "direct" else proxy,
        trust_env=False,
        timeout=httpx.Timeout(12, connect=8),
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/140.0.0.0 Safari/537.36",
            "Accept": "application/json",
        },
    ) as client:
        app.state.http = client
        yield


app = FastAPI(title="Roomwall", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1", *setting("TRUSTED_HOSTS", "")],
)


@app.middleware("http")
async def add_headers(request, call_next):
    response = await call_next(request)
    for key, value in HEADERS.items():
        response.headers.setdefault(key, value)
    return response


class NoAnswer(Exception):
    """Chaturbate refused, or did not send an answer that can be read."""


class Busy(Exception):
    """The request never left: too many are waiting, or the limit of requests a minute is used up."""


async def ask(path: str, params: dict) -> dict:
    """One request to the site, tried twice when the connection fails."""
    global waiting
    if waiting >= QUEUE_MAX:
        raise Busy
    waiting += 1
    reason = ""
    try:
        async with asyncio.timeout(WAIT_MAX):
            for _ in range(2):
                async with gate:
                    now = time.monotonic()
                    if len(sent) == SENT_MAX and now - sent[0] < 60:
                        raise Busy
                    sent.append(now)
                    reason = f"no answer in {WAIT_MAX} s"
                    try:
                        reply = await app.state.http.get(path, params=params)
                        if reply.status_code == 200:
                            return reply.json()
                    except (httpx.HTTPError, ValueError) as e:
                        reason = type(e).__name__
                        continue
                if reply.status_code == 404:
                    return {"missing": True}
                raise NoAnswer(f"HTTP {reply.status_code}")
    except TimeoutError:
        pass
    finally:
        waiting -= 1
    raise NoAnswer(reason) if reason else Busy


async def site_json(path: str, params: dict, ttl: int) -> dict:
    """One JSON answer from the site, saved for ttl seconds. An older answer covers a failed request."""
    key = (path, *sorted(params.items()))
    async with locks.setdefault(key, asyncio.Lock()):
        now = time.monotonic()
        saved = cache.get(key)
        if saved and now - saved[0] < ttl:
            return saved[1]
        refusal = HTTPException(502, REFUSED)
        if key not in failed or now - failed[key] >= FAIL_TTL:
            try:
                data = await ask(path, params)
                cache[key] = (time.monotonic(), data)
                failed.pop(key, None)
                trim()
                return data
            except Busy:
                refusal = HTTPException(503, BUSY)
            except NoAnswer as e:
                failed[key] = time.monotonic()
                log.warning("Chaturbate request failed: %s %s", path.split("/")[2], e)
        trim()
        if saved and now - saved[0] < STALE_MAX:
            return saved[1]
        raise refusal


def trim() -> None:
    """Keep memory bounded. Lists and room states have their own limits, so many of one never push out the other."""
    now = time.monotonic()
    for key in [k for k, (at, _) in cache.items() if now - at > STALE_MAX]:
        del cache[key]
    lists = [k for k in cache if k[0] == LIST_PATH]
    for keys, most in ((lists, LISTS_MAX), (cache.keys() - set(lists), STATES_MAX)):
        for key in sorted(keys, key=lambda k: cache[k][0])[:-most]:
            del cache[key]
    for key in [k for k, at in failed.items() if now - at > FAIL_TTL]:
        del failed[key]
    for key in [k for k, lock in locks.items() if k not in cache and not lock.locked()]:
        del locks[key]


def room(row: dict) -> dict:
    img = str(row.get("img") or "")
    return {
        "name": row["username"],
        "viewers": row.get("num_users") or 0,
        "followers": row.get("num_followers") or 0,
        "subject": re.sub(r"\s*#\S+", "", row.get("room_subject") or "").strip(),
        "tags": [str(t).lower() for t in row.get("tags") or []][:8],
        "location": row.get("location") or "",
        "started": row.get("start_timestamp"),
        "isNew": bool(row.get("is_new")),
        "img": img if img.startswith("https://") else "",
    }


@app.get("/api/rooms")
async def rooms(
    q: str = Query("", max_length=80),
    genders: str = Query("", max_length=10),
    region: str = "",
    tag: str = Query("", max_length=170),
    new: bool = False,
    least: int = Query(0, ge=0),
    offset: int = Query(0, ge=0, le=20000),
):
    wanted = sorted({g for g in genders.split(",") if g} or CATEGORIES)
    tags = sorted({t.strip().lstrip("#").lower() for t in tag.split(",") if t.strip()})
    if not set(wanted) <= set(CATEGORIES) or region not in REGIONS or len(tags) > PICKED_MAX or not all(TAG.fullmatch(t) for t in tags):
        raise HTTPException(422, "That filter is not available here.")
    params = {"limit": PAGE, "offset": offset}
    for key, value in (
        ("keywords", q.strip()),
        ("genders", ",".join(wanted)),
        ("regions", region),
        ("hashtags", ",".join(tags)),   # a room must carry them all
        ("new_cams", "true" if new else ""),
    ):
        if value:
            params[key] = value
    data = await site_json(LIST_PATH, params, LIST_TTL)
    total = data.get("total_count") or 0
    # A short result is padded with unrelated rooms after the real ones; total_count says where they start.
    rows = (data.get("rooms") or [])[: max(0, total - offset)]
    open_rows = [r for r in rows if not r.get("has_password")]
    kept = {r["username"]: room(r) for r in open_rows if (r.get("num_users") or 0) >= least}
    # With no match the site quietly answers with other rooms, so look for the words ourselves.
    words = q.lower().split()
    text = "\n".join(f"{r['username']} {r.get('room_subject')} {r.get('location')} {r.get('tags')}" for r in rows).lower()
    # The site lists the most watched rooms first, so a page with none over the limit is the last useful one.
    more = offset + PAGE < total and (not least or bool(kept))
    return {
        "rooms": list(kept.values()),
        "total": None if least else total,
        "next": offset + PAGE if more else None,
        "locked": len(rows) - len(open_rows),
        "matched": not words or any(w in text for w in words),
    }


async def count_tags() -> list:
    """Every tag in use with its number of live rooms, most used first. The site counts one category at a time."""
    count = Counter()
    for category in CATEGORIES:
        for page in range(1, TAGS_PAGES + 1):
            rows = (await ask(TAGS_PATH, {"page": page, "limit": 100, "g": category})).get("hashtags") or []
            for row in rows:
                name = str(row.get("hashtag") or "").lower()
                if TAG.fullmatch(name):
                    count[name] += int(row.get("room_count") or 0)
            if len(rows) < 100:
                break
    if not count:
        raise NoAnswer("no tags")
    return count.most_common()


@app.get("/api/tags")
async def tags_in_use():
    if tag_list["tags"] and tag_list["lock"].locked():      # someone is waiting for the new list already
        return {"tags": tag_list["tags"]}
    async with tag_list["lock"]:
        if time.monotonic() >= tag_list["ask_at"]:
            try:
                tag_list["tags"] = await count_tags()
                tag_list["ask_at"] = time.monotonic() + TAGS_TTL
            except (NoAnswer, Busy, KeyError, TypeError, ValueError, AttributeError) as e:
                log.warning("Chaturbate request failed: hashtags %s", e)
                tag_list["ask_at"] = time.monotonic() + 60
    if not tag_list["tags"]:
        raise HTTPException(502, REFUSED)
    return {"tags": tag_list["tags"]}


@app.get("/api/status")
async def status(names: str = Query(max_length=600)):
    asked = list(dict.fromkeys(n for n in names.lower().split(",") if n))
    if len(asked) > 9 or not all(NAME.fullmatch(n) for n in asked):
        raise HTTPException(422, "Ask for up to nine room names.")

    async def one(name: str):
        try:
            d = await site_json(f"/api/chatvideocontext/{name}/", {}, STATUS_TTL)
        except HTTPException:
            return name, None
        if d.get("missing"):
            return name, {"status": "missing", "viewers": 0, "subject": ""}
        title = re.sub(r"\s*#\S+", "", d.get("room_title") or "").strip()
        return name, {"status": d.get("room_status") or "", "viewers": d.get("num_viewers") or 0, "subject": title}

    return {n: s for n, s in await asyncio.gather(*map(one, asked)) if s and s["status"]}


@app.get("/health")
async def health():
    return {"ok": True}


_old: dict = {}


def old_engine() -> dict:
    """The page, style sheet and script for an old browser engine, made again whenever a source file changes."""
    src = [STATIC / "app.css", STATIC / "legacy-extra.css", STATIC / "compat.js"]
    stamp = [f.stat().st_mtime for f in src]
    if _old.get("stamp") != stamp:
        css, rules = legacy.convert(src[0].read_text(encoding="utf-8"), src[1].read_text(encoding="utf-8"))
        page = PAGE_HTML.replace('href="/static/app.css"', 'href="/static/old.css"').replace(
            '<script src="/static/disguise.js"', '<script src="/old.js"></script>\n<script src="/static/disguise.js"', 1)
        _old.update(stamp=stamp, css=css, page=page, js=f"window.OLD_RULES = {json.dumps(rules)};\n{src[2].read_text(encoding='utf-8')}")
    return _old


@app.get("/")
async def index(request: Request):
    """Browser engines from before 2022 get a converted style sheet and a helper script; the rest get the page as it is."""
    if legacy.is_old(request.headers.get("user-agent", "")) or "old" in request.query_params:
        return HTMLResponse(old_engine()["page"], headers={"Cache-Control": "no-store"})
    return HTMLResponse(PAGE_HTML)


@app.get("/static/old.css")
async def old_css():
    return Response(old_engine()["css"], media_type="text/css", headers={"Cache-Control": "no-store"})


@app.get("/old.js")
async def old_js():
    return Response(old_engine()["js"], media_type="text/javascript", headers={"Cache-Control": "no-store"})


@app.get("/logo.jpg")
async def logo():
    return FileResponse(STATIC / "logo.jpg")


app.mount("/static", StaticFiles(directory=STATIC), name="static")
