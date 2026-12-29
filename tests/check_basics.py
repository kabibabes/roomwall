"""Offline checks: no Chaturbate request leaves the machine. See docs/technical.md for the command."""
import asyncio
import os
import sys
from pathlib import Path

os.environ["PROXY_URL"] = "http://127.0.0.1:9"
os.environ["CATEGORIES"] = "F, c"
os.environ["TRUSTED_HOSTS"] = "a.example, My-Computer.lan"
sys.path.insert(0, str(Path(__file__).parent.parent / "app"))
import httpx  # noqa: E402
import main  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

asked, answer = [], {"code": 200}


def row(name, viewers, **more):
    return {"username": name, "num_users": viewers, "num_followers": 5, "room_subject": f"Hello #a #b from {name}", "tags": ["a", "b"],
            "location": "Here", "start_timestamp": 1798094375, "is_new": False, "has_password": False,
            "img": "https://thumb.live.mmcdn.com/ri/x.jpg", **more}


def site(request):
    asked.append(request.url)
    if answer["code"] != 200:
        return httpx.Response(answer["code"], text="<title>Just a moment...</title>")
    if "room-list" in request.url.path:
        rows = [row("one", 2000), row("two", 150), row("one", 2000), row("three", 9, has_password=True), row("four", 5, img="javascript:x")]
        return httpx.Response(200, json={"rooms": rows, "total_count": 1 if "few" in str(request.url) else 200})
    if "hashtags" in request.url.path:
        g, page = request.url.params["g"], int(request.url.params["page"])
        many = [{"hashtag": f"{g}{i}", "room_count": 1} for i in range(99)]
        rows = {("f", 1): [{"hashtag": "Asian", "room_count": 30}, *many], ("f", 2): [{"hashtag": "feet", "room_count": 40}],
                ("c", 1): [{"hashtag": "asian", "room_count": 20}, {"hashtag": "<b>", "room_count": 99}]}
        return httpx.Response(200, json={"hashtags": rows.get((g, page), []), "total": 101})
    if "gone" in request.url.path:
        return httpx.Response(404, json={})
    return httpx.Response(200, json={"room_status": "private", "num_viewers": 7, "room_title": "Hi #x"})


with TestClient(main.app, base_url="http://127.0.0.1") as c:
    main.app.state.http = httpx.AsyncClient(base_url=main.SITE, transport=httpx.MockTransport(site))
    d = c.get("/api/rooms?q=music&genders=f,c&region=AS&tag=%23New&new=true").json()
    assert [r["name"] for r in d["rooms"]] == ["one", "two", "four"] and d["next"] == 90 and d["locked"] == 1 and d["total"] == 200
    assert d["rooms"][0]["subject"] == "Hello from one" and d["rooms"][2]["img"] == ""
    assert d["matched"] is False, "none of the sample rooms mentions music"
    assert c.get("/api/rooms?q=TWO").json()["matched"] is True
    assert [r["name"] for r in c.get("/api/rooms?q=few").json()["rooms"]] == ["one"], "padding after the real results is dropped"
    p = dict(asked[0].params)
    assert p == {"limit": "90", "offset": "0", "keywords": "music", "genders": "c,f", "regions": "AS", "hashtags": "new", "new_cams": "true"}, p
    c.get("/api/rooms?tag=feet,%23Asian,,feet")
    assert asked[-1].params["hashtags"] == "asian,feet", "several tags go out as one search, in one order"
    assert c.get("/api/rooms?tag=a,b,c,d,e").status_code == 422 and c.get("/api/rooms?tag=a,b%20c").status_code == 422
    t = c.get("/api/tags").json()["tags"]
    assert t[:2] == [["asian", 50], ["feet", 40]] and len(t) == 101, t[:3]
    before = len(asked)
    c.get("/api/tags")
    assert len(asked) == before, "the tags are asked for once an hour"
    main.tag_list["ask_at"], answer["code"] = 0.0, 403
    assert c.get("/api/tags").json()["tags"][0] == ["asian", 50], "older tags cover a refusal"
    asyncio.run(main.tag_list["lock"].acquire())
    assert c.get("/api/tags").json()["tags"][0] == ["asian", 50], "nobody waits for the new list while there is an older one"
    main.tag_list["lock"].release()
    main.tag_list["tags"] = []
    before = len(asked)
    assert c.get("/api/tags").status_code == 502 and len(asked) == before, "after a refusal the site is left alone for a minute"
    answer["code"] = 200
    c.get("/api/rooms?q=anyone")
    assert asked[-1].params["genders"] == "c,f", "only the listed categories are asked for, even with none ticked"
    n = len(asked)
    c.get("/api/rooms?q=music&genders=c,f&region=AS&tag=new&new=true")
    assert len(asked) == n, "the same search within a minute is answered from memory"
    d = c.get("/api/rooms?least=1000").json()
    assert [r["name"] for r in d["rooms"]] == ["one"] and d["total"] is None and d["next"] == 90
    assert c.get("/api/rooms?least=5000").json()["next"] is None
    assert c.get("/api/rooms?offset=180").json()["next"] is None
    for bad in ("genders=z", "genders=m", "genders=t", "region=XX", "tag=a%20b", "offset=-1"):
        assert c.get(f"/api/rooms?{bad}").status_code == 422, bad
    s = c.get("/api/status?names=abc,gone").json()
    assert s == {"abc": {"status": "private", "viewers": 7, "subject": "Hi"}, "gone": {"status": "missing", "viewers": 0, "subject": ""}}, s
    for bad in ("../x", "a/b", ",".join(f"r{i}" for i in range(10))):
        assert c.get("/api/status", params={"names": bad}).status_code == 422, bad
    n = len(asked)
    c.get("/api/status?names=gone")
    assert len(asked) == n, "a room that does not exist is remembered too"
    for i in range(main.STATES_MAX + 5):
        main.cache[("a room", i)] = (main.time.monotonic() - 50, {})
    c.get("/api/rooms?q=one&least=1")
    lists = [k for k in main.cache if k[0] == main.LIST_PATH]
    assert len(main.cache) - len(lists) == main.STATES_MAX and len(lists) > 5, "many room states never push out the lists"
    for i in range(main.LISTS_MAX + 5):
        main.cache[(main.LIST_PATH, i)] = (main.time.monotonic() - 50, {})
    c.get("/api/rooms?q=one&least=1&new=true")
    assert len(main.cache) == main.STATES_MAX + main.LISTS_MAX and set(main.locks) <= set(main.cache), "memory stays bounded"
    c.get("/api/rooms?q=music&genders=c,f&region=AS&tag=new&new=true")
    answer["code"] = 403
    r = c.get("/api/rooms?q=other")
    assert r.status_code == 502 and r.json()["detail"] == main.REFUSED
    n = len(asked)
    assert c.get("/api/rooms?q=other").status_code == 502 and len(asked) == n, "a refusal is remembered for a few seconds"
    n = len(main.locks)
    for i in range(50):
        c.get(f"/api/rooms?q=refused{i}")
    assert len(main.locks) <= n + 1, "refused searches leave no locks behind"
    main.failed.update({k: at - 100 for k, at in main.failed.items()})
    c.get("/api/rooms?q=refused")
    assert len(main.failed) == 1, "a refusal is forgotten after a few seconds"
    assert c.get("/api/status?names=newone").json() == {}
    for k in main.cache:
        main.cache[k] = (main.cache[k][0] - 100, main.cache[k][1])
    assert c.get("/api/rooms?q=music&genders=c,f&region=AS&tag=new&new=true").status_code == 200, "an older answer covers a refusal"
    assert len(main.sent) == len(asked), "every request to the site is counted"
    main.sent.extend([main.time.monotonic()] * main.SENT_MAX)
    n = len(asked)
    r = c.get("/api/rooms?q=toomany")
    assert r.status_code == 503 and r.json()["detail"] == main.BUSY and len(asked) == n, "the limit a minute holds"
    main.sent.clear()
    assert c.get("/", headers={"host": "evil.example"}).status_code == 400
    assert c.get("/", headers={"host": "my-computer.lan"}).status_code == 200, "spaces and capitals in TRUSTED_HOSTS do not matter"
    assert "frame-src https://chaturbate.com" in c.get("/").headers["content-security-policy"]
    assert c.get("/static/app.js").status_code == 200 and c.get("/health").json() == {"ok": True}
    assert 'data-categories="f,c"' in c.get("/").text
    assert c.get("/logo.jpg").headers["content-type"] == "image/jpeg"

# The proxy promise: with no setting there is no start, and only the word direct means no proxy.
os.environ["PROXY_URL"] = " "
try:
    with TestClient(main.app):
        raise SystemExit("It started without PROXY_URL.")
except RuntimeError as e:
    assert "PROXY_URL" in str(e)
# An address that cannot be a proxy stops the start, and its password stays out of the log.
os.environ["PROXY_URL"] = "user:secret-word@proxy.example:8888"
try:
    with TestClient(main.app):
        raise SystemExit("It started with a PROXY_URL that has no http://.")
except RuntimeError as e:
    assert "http://" in str(e) and "secret-word" not in str(e)


async def queue_full():
    """Requests that never leave are not counted or remembered as failed, and a second try counts too."""
    def broken(request):
        asked.append(request.url)
        raise httpx.ConnectError("no route")

    async def code(n):
        try:
            await main.site_json("/api/chatvideocontext/x/", {"n": n}, 1)
        except main.HTTPException as e:
            return e.status_code, main.time.monotonic() - start

    main.app.state.http = httpx.AsyncClient(base_url=main.SITE, transport=httpx.MockTransport(broken))
    for box in (main.sent, main.failed, asked):
        box.clear()
    main.WAIT_MAX = 0.5
    for _ in range(3):
        await main.gate.acquire()
    start = main.time.monotonic()
    got = await asyncio.gather(*map(code, range(main.QUEUE_MAX + 10)))
    assert {c for c, _ in got} == {503} and not asked and not main.sent and not main.failed
    assert sum(t < 0.4 for _, t in got) == 10, "only QUEUE_MAX requests wait, the others are refused at once"
    assert main.waiting == 0
    for _ in range(3):
        main.gate.release()
    main.sent.extend([main.time.monotonic()] * (main.SENT_MAX - 1))
    assert (await code("retry"))[0] == 503 and len(asked) == 1, "a second try over the limit is not sent"
    main.sent.clear()
    assert (await code("again"))[0] == 502 and len(asked) == 3 == len(main.sent) + 1, "a failed connection is tried twice"


asyncio.run(queue_full())
assert main.setting("NOT_SET", "f,m,c,t") == ["f", "m", "c", "t"]
used, client = [], httpx.AsyncClient
main.httpx.AsyncClient = lambda **k: used.append(k["proxy"]) or client(**k)
for value in ("Direct ", "http://127.0.0.1:9"):
    os.environ["PROXY_URL"] = value
    with TestClient(main.app):
        pass
assert used == [None, "http://127.0.0.1:9"], used
# Browser engines from before 2022 get the converted style sheet and the helper script; the rest get the page as it is.
with TestClient(main.app, base_url="http://a.example") as old_check:
    new_page = old_check.get("/").text
    old_page = old_check.get("/", headers={"user-agent": "Mozilla/5.0 (Linux; Android 11) Chrome/83.0.4103.120 Safari/537.36"}).text
    assert 'href="/static/app.css"' in new_page and "/old." not in new_page
    assert 'href="/static/old.css"' in old_page and 'src="/old.js"' in old_page and "/static/app.css" not in old_page
    old_css = old_check.get("/static/old.css").text
    assert not any(word in old_css for word in ("oklch(", ":has(", "@container", "dvh")), "nothing the old engine cannot read is left"
    assert old_check.get("/old.js").text.startswith("window.OLD_RULES = {")
print("ok")
