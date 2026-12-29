# Roomwall

**Watch as many live Chaturbate rooms as you like, all on one screen.**

![Six rooms play on one wall. Someone knocks, one key turns the page into an office budget, and the same key brings the rooms back](docs/hide-key.gif)

One room rarely holds you all night. Put everyone you like on one wall, give the best show the big spot, and let the rest play underneath. When another room heats up, one click brings it to the front.

There is nothing to learn. Press the heart on a room and it is on your wall.

**[Try the demo](https://kabibabes.github.io/roomwall/)** in your browser. Its rooms are invented and its videos are only moving colours, so it is safe to open anywhere.

**[Test your computer](https://kabibabes.github.io/roomwall/video-test/)** to see how many live videos it can play at once. The test takes about a minute, and there is nothing to install.

![The Wall page: one large stream with five smaller ones below it](docs/wall.jpg)

> **Adults only.** Roomwall shows live adult streams from another website. It is an independent project with no link to Chaturbate. Use it only where that is legal, and follow Chaturbate's terms.

## What you get

- **Everyone on one page.** Add as many rooms as your connection can carry. One click moves any of them into the big spot.
- **Ask for everything you like at once.** Pick up to four tags, such as blonde and feet. Rooms with all of them come first, then the ones that come close. Suggestions appear as you type, with how many rooms are live for each.
- **Find your type fast.** Filter by category, region, viewers or new rooms, or search a name or topic. The pictures refresh every 15 seconds, so you see who is worth a click.
- **Look before you add.** Open a preview with sound, then flick from room to room with the left and right arrow keys until someone stops you.
- **Find their videos.** The Recs button on each stream opens the performer's own room page, where any videos they share are listed.
- **Hear the ones you want.** Each video has its own speaker button, so sound can come from one room or several. One button turns every sound off, or all of them on.
- **Favourites ready when you are.** Star the ones you like. Roomwall shows who is live, and one button puts them all on your wall.
- **Pick while you browse Chaturbate.** An optional [browser script](#pick-rooms-on-chaturbate-itself) puts a heart on every room there. Collect as you go, then play them all together with one press.
- **Nothing in the way.** Theatre mode leaves only the videos, each one whole and as big as your screen allows. Names and buttons show on the one you point at.
- **Someone at the door?** Press the key left of 1. Your wall turns into a dull office budget and every video stops. Press it again and your wall is back.
- **No dead screens.** When a room goes private or offline, its place says so and offers you a swap. The two arrows on any stream swap it for another room.
- **Fits the screen within reach.** Phone, tablet or desktop.
- **Keeps to itself.** No account, no tracking, and the browser tab says only "Roomwall". Your wall, favourites and filters are saved only in your browser. The videos come straight from Chaturbate, which sees you as it does on its own site.

| Browse and pick | Theatre mode on the wall |
| --- | --- |
| ![The Browse page with two tags chosen: rooms with both come first, beside a plan of the wall](docs/browse.jpg) | ![Theatre mode on the wall: only the videos, with the name and buttons on the one under the mouse](docs/wall-theatre.jpg) |
| **Theatre mode while you browse** | **On your phone** |
| ![Theatre mode on the Browse page: only room pictures, with the name and buttons on the one under the mouse](docs/theatre.jpg) | <img src="docs/phone.jpg" width="200" alt="The Browse page on a phone"> |

The rooms in these pictures are invented.

## Get it running

1. Install [Docker](https://docs.docker.com/get-docker/).
2. Open a terminal and run this one line:

   ```sh
   docker run -d --name roomwall --restart unless-stopped -p 127.0.0.1:8982:8982 -e PROXY_URL=direct ghcr.io/kabibabes/roomwall
   ```
3. Open http://localhost:8982.

`docker stop roomwall` stops it, and `docker start roomwall` brings it back.

To use a VPN, choose the categories or open it on your phone, [set it up with Docker Compose](docs/technical.md#setting-it-up-with-docker-compose) instead.

**Where it was tested**

- **Tested and working:** on your own computer or over Tailscale, with a VPN or proxy.
- **Not tested:** at home without a proxy, or on a public domain.
- **Does not work:** Cloudflare Workers. Chaturbate refused them in December 2026.

## Getting around

- **Heart and star.** The heart puts a room on your wall. The star saves it as a favourite.
- **Offline rooms.** The list shows live rooms only. Search for a room's full name to find it while it is offline, then press its star.
- **Sizes.** Spotlight is one large stream with small ones below it. Fit shows every stream in the window at the largest size that fits. Small, Medium and Large show them all at the same size.
- **Other tabs.** The streams stop while Roomwall's tab is not in front, and start again when you come back.
- **Theatre mode.** The round button at the bottom right holds the settings. Drag it anywhere, and it stays there. On a phone it shrinks after three seconds: the first tap brings it back, the second opens the menu. Point at it to see Exit as well.
- **Hide everything.** Press the key left of 1, or the crossed-out eye: at the top right, in the bar at the bottom on a phone, and beside Exit in Theatre mode. The same key brings you back, and so does the icon at the top left of the sheet. The address bar and your browser history stay as they are. Add `?hidden` to the end of Roomwall's address and it opens already hidden.
- **Clear wall** empties the wall, and Undo brings the streams back.
- **Each browser** keeps its own wall and favourites.

## Pick rooms on Chaturbate itself

If you already know your way around Chaturbate, keep browsing there and send rooms to your wall. This works in a browser on a computer.

1. Add [Violentmonkey](https://violentmonkey.github.io/get-it/) or [Tampermonkey](https://www.tampermonkey.net/) to your browser. It runs small scripts on the sites you choose. In Chrome, also open the extension's details and switch on **Allow User Scripts**.
2. Open the [Roomwall script](https://github.com/kabibabes/roomwall/raw/main/browser/roomwall.user.js) and press **Install**.
3. On Chaturbate, press the heart on each room you like, then **Play 3 rooms on my wall** at the bottom. The first time, the script asks for the address of your Roomwall page.

The script contacts no server. Your picks and the address stay in your browser.

## If something is not right

| What you see | What to do |
| --- | --- |
| A stream stays silent | Move over the video and press the speaker at its bottom left once. Your browser remembers this for later streams. |
| Videos stay black but the list works | An ad blocker may be stopping the player, or Chaturbate may refuse your connection or country. |
| "Chaturbate did not answer" | Chaturbate probably refuses your country or address. [Use a VPN or proxy](docs/technical.md#using-a-vpn-or-proxy). |

More answers are in the [technical details](docs/technical.md#when-something-goes-wrong).

## Do more with it

- [Choose which categories are listed](docs/technical.md#settings)
- [Open it on your phone and other devices](docs/technical.md#opening-it-on-your-phone-and-other-devices)
- [Get a phone alert when a favourite goes live](docs/technical.md#phone-alert-when-a-room-goes-live)
- [Put it on the internet for other people](docs/technical.md#putting-it-on-the-internet)
- [See how it works or change the code](docs/technical.md#how-it-works)

## Licence

Free to use and change under the [MIT licence](LICENSE). The fonts have [their own licences](docs/technical.md#licences).
