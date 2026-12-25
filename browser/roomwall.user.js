// ==UserScript==
// @name         Roomwall: pick rooms for your wall
// @namespace    https://github.com/kabibabes/roomwall
// @version      1.0.0
// @description  Press the heart on any Chaturbate room while you browse, then play all the rooms you picked together on your own Roomwall page.
// @author       kabibabes
// @license      MIT
// @homepageURL  https://github.com/kabibabes/roomwall
// @supportURL   https://github.com/kabibabes/roomwall/issues
// @downloadURL  https://github.com/kabibabes/roomwall/raw/main/browser/roomwall.user.js
// @updateURL    https://github.com/kabibabes/roomwall/raw/main/browser/roomwall.user.js
// @match        https://chaturbate.com/*
// @match        https://*.chaturbate.com/*
// @exclude      https://*.chaturbate.com/embed/*
// @exclude      https://chaturbate.com/embed/*
// @noframes
// @inject-into  content
// @sandbox      DOM
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_openInTab
// @grant        GM_registerMenuCommand
// ==/UserScript==

/* This script asks no server for anything. It keeps the picked names and your Roomwall address in your browser,
   and opens that address with the names after the #, a part that browsers never send to a server. */

(() => {
  'use strict';

  const MOST = 50;      // Roomwall takes this many rooms at once
  const HEART = 'M12 20.5C5 15.5 3 12 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7C21 12 19 15.5 12 20.5z';
  const picks = () => GM_getValue('picks', []);
  const home = () => GM_getValue('address', '');

  GM_addStyle(`
    :has(> .rw-heart) { position: relative; }
    .rw-heart, .rw-bar { font: 600 14px/1.2 system-ui, sans-serif; color: #fff; }
    .rw-heart { all: unset; box-sizing: border-box; position: absolute; top: 4px; left: 4px; z-index: 5; width: 36px; height: 36px; display: grid; place-items: center;
      border-radius: 50%; background: rgb(20 8 16 / .72); cursor: pointer; }
    .rw-heart[hidden] { display: none; }
    .rw-heart svg { width: 20px; height: 20px; fill: none; stroke: #fff; stroke-width: 2; stroke-linejoin: round; }
    .rw-heart:hover { background: rgb(20 8 16 / .95); }
    .rw-heart[aria-pressed="true"] { background: #d81b60; }
    .rw-heart[aria-pressed="true"] svg { fill: #fff; }
    .rw-bar { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 2147483000; display: flex; gap: 4px; padding: 4px; border-radius: 28px; background: #1c0b16; box-shadow: 0 4px 20px rgb(0 0 0 / .5); }
    .rw-bar[hidden] { display: none; }
    .rw-bar button { all: unset; box-sizing: border-box; min-height: 44px; padding: 0 20px; border-radius: 24px; cursor: pointer; white-space: nowrap; }
    .rw-bar .rw-open { background: #d81b60; }
    .rw-bar button:hover { filter: brightness(1.15); }
    .rw-heart:focus-visible, .rw-bar button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
  `);

  function make(tag, props, ...kids) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  }
  function drawHeart() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', HEART);
    svg.append(path);
    return svg;
  }

  /* ---------- your Roomwall address ---------- */
  function askAddress() {
    let answer = home() || 'http://localhost:8982';
    for (;;) {
      answer = prompt('Where does your Roomwall page open?\n\nNo Roomwall yet? It is free: github.com/kabibabes/roomwall', answer);
      if (answer == null) return '';
      try {
        const url = new URL(answer.trim());
        if (/^https?:$/.test(url.protocol)) { url.hash = ''; GM_setValue('address', url.href); return url.href; }
      } catch { /* not an address: ask again */ }
      alert('Please write the whole address, for example http://localhost:8982');
    }
  }
  GM_registerMenuCommand('Set my Roomwall address', askAddress);

  /* ---------- picking ---------- */
  function toggle(name) {
    if (!/^[a-z0-9_]{1,60}$/.test(name)) return;
    const now = picks();
    if (now.includes(name)) GM_setValue('picks', now.filter((n) => n !== name));
    else if (now.length < MOST) GM_setValue('picks', [...now, name]);
    else alert(`You picked ${MOST} rooms, the most Roomwall takes at once. Open your wall first.`);
    draw();
  }
  function openWall() {
    const known = home(), address = known || askAddress();
    if (!address) return;
    const url = `${address}#add=${picks().join(',')}`;
    // The name brings back the tab this page opened before. A blocked pop-up opens as an ordinary tab instead.
    if (!window.open(url, 'roomwall')) GM_openInTab(url, { active: true });
    if (known) clear(); else draw();      // the first time the address may be wrong, so the picks stay
  }
  function clear() { GM_setValue('picks', []); draw(); }
  /* Only a real press counts. The page's own code could press these buttons too. */
  const pressed = (does) => (e) => { e.preventDefault(); e.stopPropagation(); if (e.isTrusted) does(); };
  const open = make('button', { type: 'button', className: 'rw-open', onclick: pressed(openWall) });
  const bar = make('div', { className: 'rw-bar', hidden: true }, open, make('button', { type: 'button', textContent: 'Clear', onclick: pressed(clear) }));

  /* A room is a link with data-room around its picture. The heart goes beside that link, not inside it, and reads the
     name when it is pressed, because Chaturbate can put another room in the same place. */
  const linkIn = (box) => box.querySelector('a[data-room]:has(img, .room_thumbnail)');
  function draw() {
    for (const link of document.querySelectorAll('a[data-room]:has(img, .room_thumbnail)')) {
      const box = link.closest('li') || link.parentElement;
      if (box.querySelector('.rw-heart')) continue;
      box.append(make('button', { type: 'button', className: 'rw-heart', onclick: pressed(() => toggle(linkIn(box).dataset.room)) }, drawHeart()));
    }
    const now = picks();
    for (const heart of document.querySelectorAll('.rw-heart')) {
      const name = linkIn(heart.parentElement)?.dataset.room, on = String(now.includes(name));
      heart.hidden = !name;
      if (heart.getAttribute('aria-pressed') !== on) heart.setAttribute('aria-pressed', on);
      const label = on === 'true' ? `Take ${name} off your picks` : `Pick ${name} for your wall`;
      if (heart.title !== label) { heart.title = label; heart.setAttribute('aria-label', label); }
    }
    const words = `Play ${now.length === 1 ? '1 room' : `${now.length} rooms`} on my wall`;
    if (open.textContent !== words) open.textContent = words;
    if (bar.hidden !== !now.length) bar.hidden = !now.length;
    if (!bar.isConnected) document.body.append(bar);
  }

  let waiting = false;
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    setTimeout(() => { waiting = false; draw(); }, 200);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-room'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });      // picks from another tab
  draw();
})();
