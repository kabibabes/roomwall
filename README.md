# Roomwall

**Watch as many live Chaturbate rooms as you like, all on one screen.**

One room rarely holds you all night. Put everyone you like on one wall, give the best show the big spot, and let the rest play underneath. When another room heats up, one click brings it to the front.

There is nothing to learn. Press the heart on a room and it is on your wall.

![The Wall page: one large stream with five smaller ones below it](docs/wall.jpg)

![The Browse page: search, filters, favourites and room cards beside a plan of the wall](docs/browse.jpg)

![Theatre mode on the Browse page: only room pictures, with the name and buttons on the one under the mouse](docs/theatre.jpg)

![Theatre mode on the wall: only the videos, with the name and buttons on the one under the mouse](docs/wall-theatre.jpg)

<img src="docs/phone.jpg" width="300" alt="The Browse page on a phone">

The rooms, numbers and pictures in these screenshots are invented. The server was set to list two categories.

> **Adults only.** Roomwall shows live adult streams from another website. It is an independent project with no link to Chaturbate. Use it only where that is legal, and follow Chaturbate's terms.

## What you get

- **Everyone on one page.** Add as many rooms as your connection can carry. One click moves any of them into the big spot.
- **Find your type fast.** Filter by tag, category, region, viewers or new rooms, or search a name or topic. The pictures refresh every 15 seconds, so you see who is worth a click.
- **Look before you add.** Open a preview with sound, then flick from room to room with the left and right arrow keys until someone stops you.
- **Hear only the one you want.** Sound comes from one room at a time. Press the speaker on another and the sound moves there.
- **Favourites ready when you are.** Star the ones you like. Roomwall shows who is live, and one button puts them all on your wall.
- **Nothing in the way.** Theatre mode leaves only the videos, edge to edge. Names and buttons show on the one you point at.
- **No dead screens.** When a room goes private or offline, its place says so and offers you a swap.
- **Fits the screen within reach.** Phone, tablet or desktop.
- **Keeps to itself.** No account, no tracking, and the browser tab says only "Roomwall". Your wall, favourites and filters are saved only in your browser.

## Good to know

- **Four sizes.** Spotlight is one large stream with small ones below it. Small, Medium and Large put four, three or two equal streams in a row on a wide window, and Small puts more in a row on a long wall.
- **Heart and star.** The heart puts a room on the wall. The star saves it as a favourite.
- **Clear wall** empties the wall, and Undo brings the streams back.
- **Theatre mode** works on both pages. The round button at the bottom right holds the settings, and pointing at it also shows Leave.
- **Two endpoints for your own scripts**, for example a phone alert when a favourite goes live. See [Use it from your own scripts](#use-it-from-your-own-scripts).
- **Keyboard and reduced motion** are supported.
- **Your choices** are saved separately for each web address you open Roomwall at. Roomwall has no database and sets no cookies of its own.

The server receives searches and room names, because it looks them up for you. It keeps the answers in memory for a short time and writes neither to its log.

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose.

Clone or download this repository. Then, in its folder:

```sh
cp .env.example .env
docker compose up -d --build
```

In the Windows Command Prompt, write `copy` in place of `cp`.

Open http://localhost:8982.

If the page says that Chaturbate did not answer, your server's address or country is probably refused. See [Using a VPN or proxy](#using-a-vpn-or-proxy).

To update, get the new files and run `docker compose up -d --build` again. To stop and remove Roomwall, run `docker compose down`.

## Settings

Set these in `.env`, then run `docker compose up -d` again. A variable with the same name in your shell wins over `.env`.

| Setting | Default | What it does |
| --- | --- | --- |
| `PROXY_URL` | none; `.env.example` says `direct` | How the server reaches Chaturbate: `direct`, or the address of an HTTP proxy such as `http://host:8888`. |
| `TRUSTED_HOSTS` | empty | Host names or IP addresses people use to open the page, separated by commas, without `https://` or a port, such as `rooms.example.com,192.168.1.5`. `localhost` and `127.0.0.1` always work; anything else gets a 400 error until you add it. |
| `CATEGORIES` | `f,m,c,t` | Rooms to list: `f` female, `m` male, `c` couple, `t` trans. Categories left out never appear, in the filters or in the list. |
| `LISTEN_ADDRESS` | `127.0.0.1` | Address on your computer that Roomwall listens on. With `0.0.0.0`, everyone who can reach your computer can open Roomwall, which has no login. |
| `LISTEN_PORT` | `8982` | Port on your computer. |

Roomwall does not start while `PROXY_URL` is missing or blank. That way, a server meant to use a proxy never connects from its own address because a setting was lost.

## Using a VPN or proxy

Chaturbate refuses some countries and many data centre addresses. A proxy or VPN set here covers only the server's requests, which are the room list and the room states. Videos and thumbnails load straight from Chaturbate, which sees each viewer's own address.

**With your own HTTP proxy,** set `PROXY_URL` to its address. Inside the container `localhost` means the container itself, so give your computer's network address for a proxy on the same computer.

**With a VPN,** a second Compose file runs [gluetun](https://github.com/qdm12/gluetun), a VPN client, in a container beside Roomwall.

1. In `.env`, remove the `#` in front of `COMPOSE_FILE=compose.yaml:compose.vpn.yaml`. On Windows, write `;` in place of the `:`. Without this line, `docker compose up -d` runs Roomwall without the VPN.
2. Fill in your provider, WireGuard key and country in the lines below it. Leave the `PROXY_URL` line as it is; the VPN file overrides it.
3. Get the provider's current server list once. The list built into gluetun can be too old to connect.

   ```sh
   docker compose run --rm --no-deps vpn update -enduser -providers nordvpn
   ```

   Replace `nordvpn` with your provider's name.
4. Start it.

   ```sh
   docker compose up -d --build
   ```

The [gluetun wiki](https://github.com/qdm12/gluetun-wiki) says where to find the key for each provider. Some providers need more than a key and a country, such as `WIREGUARD_ADDRESSES`. Add those lines under `environment:` of the `vpn` service in `compose.vpn.yaml`.

## Putting it on the internet

Roomwall has no login. By default only your own computer can open it. To let other people in:

1. Put a reverse proxy with HTTPS in front, such as Caddy or nginx, and send it to `127.0.0.1:8982`. Never open port 8982 itself to the internet: a few hundred idle connections would block everyone else.
2. Add the public host name to `TRUSTED_HOSTS`.
3. Limit requests per visitor in the reverse proxy. Without a limit, one visitor can use up the shared allowance below. Room states get a lower limit, because one request can ask for nine rooms. Caddy needs a plugin for this. nginx has it built in:

   ```nginx
   # in the http block
   limit_req_zone $binary_remote_addr zone=roomwall_lists:10m rate=1r/s;
   limit_req_zone $binary_remote_addr zone=roomwall_states:10m rate=10r/m;

   # in the server block
   proxy_set_header Host $host;
   location / {
       proxy_pass http://127.0.0.1:8982;
   }
   location /api/rooms {
       limit_req zone=roomwall_lists burst=10 nodelay;
       proxy_pass http://127.0.0.1:8982;
   }
   location /api/status {
       limit_req zone=roomwall_states burst=10 nodelay;
       proxy_pass http://127.0.0.1:8982;
   }
   ```

4. Add a login or an age check in the reverse proxy if your country or your visitors need one.

For your own devices only, a private network such as Tailscale is simpler: run `tailscale serve --bg 8982` in place of step 1, add the name it shows to `TRUSTED_HOSTS`, and skip steps 3 and 4.

All visitors share the server's address, so the server limits itself:

| Limit | Value |
| --- | --- |
| Requests to Chaturbate | 300 a minute, at most three at the same time |
| Requests running or waiting for their turn | 30, each for 20 seconds at most |
| The same list is asked for again after | 60 seconds |
| The same room's state is asked for again after | 45 seconds |
| Answers kept in memory | 150 lists and 1,000 room states |
| After a failure, the same request is sent again after | 10 seconds |

When Chaturbate stops answering, answers up to ten minutes old are still used. A search costs one to three requests to Chaturbate, and so does each "Show more" or further scroll in Theatre mode. Each minute, an open wall costs one for each stream, and an open Browse page costs one for each favourite, 45 at most. Visitors who look at the same rooms share the answers.

## Use it from your own scripts

The page gets its rooms from two addresses that answer in JSON, and your scripts can use them too. The [table below](#how-it-works) lists what they accept. Some ideas:

- **Know when a favourite goes live.** The script below sends an alert to your phone.
- **See who is on at a glance.** Dashboards that read JSON, such as Homepage or Home Assistant, can show a room's state or the number of live rooms.
- **Learn when a favourite is usually on.** Save the room's state and viewers every ten minutes, and after a week you know when to look.
- **Get a shortlist.** List the most watched rooms for a tag you like, or only the new ones.

### Phone alert when a room goes live

This uses [ntfy](https://ntfy.sh), a free app that shows a message sent to a topic you choose. Anyone who knows the topic's name can read it, so make the name long and random. The room names pass through the ntfy server.

You need `curl` and `jq`. Save this as `live-alert.sh`:

```sh
#!/bin/sh
ROOMWALL=http://localhost:8982
ROOMS=first_room,second_room        # nine at most
TOPIC=https://ntfy.sh/change-this-to-something-long-and-random
SEEN="$HOME/.roomwall-seen"         # rooms you were already told about

touch "$SEEN"
curl -fsS "$ROOMWALL/api/status?names=$ROOMS" |
jq -r 'to_entries[] | "\(.key) \(.value.status)"' |
while read -r room state; do
  case $state in
    public)
      grep -qxF "$room" "$SEEN" && continue
      curl -fsS -d "$room is live" "$TOPIC" > /dev/null && echo "$room" >> "$SEEN" ;;
    offline)
      grep -vxF "$room" "$SEEN" > "$SEEN.new"
      mv "$SEEN.new" "$SEEN" ;;
  esac
done
```

Run it every five minutes with a line in `crontab -e`:

```
*/5 * * * * sh /path/to/live-alert.sh
```

You get one alert each time a room comes online. A break for a private show does not send a second one.

### The most watched rooms for a tag

```sh
curl -fsS "http://localhost:8982/api/rooms?tag=blonde&least=100" |
  jq -r '.rooms | sort_by(-.viewers)[:10][] | "\(.viewers) \(.name)"'
```

Add `&new=true` for new rooms only.

### Before you rely on it

- A room's state is `public` when anyone can watch. Other states include `private`, `group`, `hidden`, `away`, `offline` and `missing`, which means no room has that name.
- A room is left out of the answer when Chaturbate did not reply. Treat that as unknown, not as offline.
- Each room you ask about costs one request to Chaturbate, and answers are kept for about a minute. Every five minutes is often enough.
- If your Roomwall is behind a login, your script has to log in too.

## How it works

```
browser ──── page, room list, room states ────> Roomwall server ──(proxy or VPN)──> Chaturbate
browser ──── videos and thumbnails ───────────────────────────────────────────────> Chaturbate
```

- `app/main.py` is a small [FastAPI](https://fastapi.tiangolo.com/) server. It exists because browsers may not read Chaturbate's room list from another website.
- `app/static/` is the page: plain JavaScript, CSS and HTML, with no framework and no build step.

| Address | Answer |
| --- | --- |
| `GET /api/rooms` | Live rooms. Accepts `q`, `genders`, `region`, `tag`, `new`, `least` (viewers) and `offset`. |
| `GET /api/status?names=a,b` | State, viewers and subject of up to nine rooms. |
| `GET /health` | `{"ok": true}` while the server runs. |
| `GET /logo.jpg` | The logo, for app dashboards. |

### Notes on Chaturbate's side

Chaturbate does not document the parts used here, and they can change without notice. These notes were correct in December 2026.

**Room list** (`/api/ts/roomlist/room-list/`)

- It takes `limit` (100 at most), `offset`, `keywords`, `genders`, `regions` (`NA,SA,ER,AS,O`), `hashtags` and `new_cams=true`.
- Rooms come most watched first, with a few promoted rooms mixed in, so a page can hold more rows than `limit`.
- A search with few results is padded with unrelated rooms after the real ones. `total_count` counts the real ones, and the server drops the rest.
- A search with no result returns other rooms. The server then answers `matched: false` and the page says so.
- No sort option was accepted, and rooms carry no HD marker.

**Room state** (`/api/chatvideocontext/<room>/`) gives `room_status`, `num_viewers` and `room_title`. A 404 means there is no such room.

**Player** (`/embed/<room>/`)

- `embed_video_only=1` shows the video alone. Without `disable_overlay=1` an invisible link covers it and opens the room in a new tab.
- The player remembers its sound setting in the browser, once per web address, and starts muted until its own speaker is pressed. Silent players on the same address would save "muted" again. So the stream with sound uses `chaturbate.com` and the silent ones use `de.chaturbate.com`, which plays the same video.
- The player's page is slightly taller than its video, so the frame has scrolling turned off.
- The frame is sandboxed without pop-up or page-change permission.

**Thumbnails** change about every 15 seconds at the same address. A new number after the `?` brings the new picture.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| "Chaturbate did not answer" | Read `docker compose logs roomwall`. `HTTP 403` means that Chaturbate refuses the server's address: try another country or proxy. `ConnectError` or `no answer in 20 s` means that the server cannot get through: check your internet connection, proxy or VPN. |
| `Invalid host header` | Add the name in your address bar to `TRUSTED_HOSTS`. |
| "Roomwall has too many visitors" | The server's [limits](#putting-it-on-the-internet) are used up. Wait a minute, and limit requests per visitor in your reverse proxy. |
| A stream stays silent | Move over the video and press the speaker at its bottom left once. Your browser remembers this for later streams. |
| Videos stay black but the list works | Your own connection or country may be refused, or an ad blocker is stopping the player. |
| The VPN container never becomes healthy | Get the server list again with the `update` command above, then read `docker compose logs vpn`. |
| The container restarts again and again | Read `docker compose logs roomwall`. A `PROXY_URL` without `http://` or an unknown letter in `CATEGORIES` stops the start, and the log says which. |

## Development

The checks run without the internet, against made-up answers. They need the `.env` file from the quick start:

```sh
docker compose build
docker compose run --rm --no-deps -T -v ./tests:/tests:ro roomwall python /tests/check_basics.py
```

They print `ok` when everything passes. Exact versions of every library are in `app/requirements.txt`; the ones chosen by hand are in `app/requirements.in`.

`design/logo.html` draws the picture in `app/static/logo.jpg`. Open it in a browser to change it.

Ideas for later are in [TODO.md](TODO.md).

If you find a security problem, open an issue that says so without the details, and ask for a private way to send them.

## Licence

The code, logos, drawings and screenshots are under the [MIT licence](LICENSE). The rooms in the screenshots are invented.

The fonts have their own licences:

- `400.woff2`, `500.woff2`, `600.woff2` and `700.woff2` are Barlow, copyright 2017 The Barlow Project Authors, under the [SIL Open Font License 1.1](licenses/Barlow-OFL-1.1.txt).
- `neon.woff2` is Yellowtail, copyright 2011 Brian J. Bonislawsky DBA Astigmatic, under the [Apache License 2.0](licenses/Yellowtail-Apache-2.0.txt).

Chaturbate is a trademark of its owner. Streams, pictures and room texts belong to the people who make them.
