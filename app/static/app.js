import { NAME, makeSheet } from './sheet.js';

const SITE = 'https://chaturbate.com', SILENT_SITE = 'https://de.chaturbate.com';
// The server says which categories it lists (its CATEGORIES setting).
const CATEGORIES = [['f', 'Female'], ['m', 'Male'], ['c', 'Couple'], ['t', 'Trans']]
  .filter(([v]) => document.documentElement.dataset.categories.split(',').includes(v));
const REGIONS = [['', 'Any region'], ['NA', 'North American'], ['SA', 'South American'], ['ER', 'Euro Russian'], ['AS', 'Asian'], ['O', 'Other region']];
const LEAST = [[0, 'Any number'], [100, '100 or more'], [1000, '1,000 or more']];
const SORTS = [['watched', 'Most watched'], ['started', 'Newest online'], ['name', 'Room name']];
const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
// The wall's sizes and how many streams each puts in a row. Spotlight is one large stream with the others small.
// Fit picks the number in a row that shows every stream in the window at the largest size.
const WALL_SIZES = [['spotlight', 'Spotlight'], ['fit', 'Fit'], ...SIZES], IN_A_ROW = { small: 4, medium: 3, large: 2 };
const NO_FILTERS = { genders: [], region: '', least: 0, tags: [], fresh: false };
const DEFAULTS = { q: '', ...NO_FILTERS, sort: 'watched', wall: [], wallSize: 'spotlight', details: false, faves: [], theatre: false, spot: null, size: 'medium' };
const FAVES_MAX = 45;   // five status requests a minute at most
const TAGS_MAX = 4;     // tags in one search, as on the server
const SENT_MAX = 50;    // rooms taken from one address
const MANY = 9;         // more videos than this can slow a phone or an old computer, so the page says so once
const GAP = 10, THEATRE_GAP = 2, STRIP = 44, KEY = 'roomwall';
// Old browser engines space the tiles with a margin on every tile, so each row of the wall is one gap wider there.
const SPARE = document.documentElement.classList.contains('old-engine') ? GAP : 0;

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 700px)'), touch = matchMedia('(hover: none)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const S = load();
const sound = new Set();   // names of the rooms with sound on
let swapAt = null;         // wall position the next pick replaces
let view = 'browse';
let filtersOpen = false;
const emptyFeed = () => ({ rooms: [], order: [], cards: new Map(), grew: true, tags: S.tags, stages: tagStages(S.tags), next: 0, total: null, locked: 0, matched: true, named: null, loading: false, error: '' });
let feed = emptyFeed();
let request;
const tiles = new Map();   // room name -> { el, screen, mode, ... }
const faveStates = new Map();   // the same for favourites
const states = new Map();  // room name -> { status, viewers, subject, since }

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    const s = { ...DEFAULTS, ...saved };
    if (!Array.isArray(s.wall) || !Array.isArray(s.genders) || !Array.isArray(s.faves)) return { ...DEFAULTS };
    // Drop categories no longer offered. With only one offered there is nothing to choose.
    // Before several tags were possible, one was kept as text.
    s.tags = (Array.isArray(s.tags) && s.tags.length ? s.tags : [s.tag]).filter((t) => typeof t === 'string' && t).slice(0, TAGS_MAX);
    delete s.tag;
    s.q = '';      // a search ends with a refresh; the filters and the sort stay
    s.genders = CATEGORIES.length > 1 ? s.genders.filter((g) => CATEGORIES.some(([v]) => v === g)) : [];
    return s;
  } catch { return { ...DEFAULTS }; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window: nothing is kept */ } }

/* ---------- small helpers ---------- */
const PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20.5C5 15.5 3 12 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7C21 12 19 15.5 12 20.5z"/>',
  loved: '<path fill="currentColor" d="M12 20.5C5 15.5 3 12 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7C21 12 19 15.5 12 20.5z"/>',
  star: '<path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.4-4.2 6-.8z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', bin: '<path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  on: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  off: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  lead: '<rect x="3" y="4" width="18" height="10" rx="1"/><path d="M4 19h4M10 19h4M16 19h4"/>',
  recs: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>',
  rows: '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M2 12h20M8.7 5v14M15.3 5v14"/>',
  hide: '<path d="M3 3l18 18M10 5.6a10 10 0 0 1 2-.2c5 0 8.5 4 9.5 6.6a12 12 0 0 1-2.6 3.8M6.3 7.2A12.6 12.6 0 0 0 2.5 12c1 2.6 4.5 6.6 9.5 6.6a9.9 9.9 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
};
function icon(name, size = 20) {
  const t = document.createElement('template');
  t.innerHTML = `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return t.content.firstChild;
}
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'key') el.dataset.key = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((c) => c != null && c !== false));
  return el;
}
const button = (label, name, cls, onclick, props) => h('button', { type: 'button', class: `btn ${cls || ''}`, onclick, ...props }, name && icon(name), h('span', {}, label));
const iconButton = (name, label, onclick, props) => h('button', { type: 'button', class: 'ib', 'aria-label': label, title: label, onclick, ...props }, icon(name));
const segments = (label, options, value, onchange) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) =>
  h('button', { type: 'button', key: `size-${v}`, 'aria-pressed': String(value === v), onclick: () => onchange(v) }, t)));
function select(label, options, value, onchange, props) {
  const el = h('select', { 'aria-label': label, onchange: () => onchange(el.value), ...props }, options.map(([v, t]) => h('option', { value: v }, t)));
  el.value = value;
  return el;
}
/* Replace a box's content and put keyboard focus back on the same control. */
function rebuild(box, ...kids) {
  const key = box.contains(document.activeElement) && document.activeElement.dataset.key;
  box.replaceChildren(...kids.flat().filter(Boolean));
  if (key) box.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus();
}
/* Focus the button with this key that is on screen, or the corner button in Theatre mode. */
const focusKey = (key) => ([...document.querySelectorAll(`[data-key="${key}"]`)].find((b) => b.offsetParent && !b.disabled) || $('corner')).focus();
const num = (n) => Number(n || 0).toLocaleString('en');
const watching = (n) => (n == null ? '' : `${num(n)} watching`);      // unknown for a room that came by name only
const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
function liveFor(started) {
  const min = Math.floor(Date.now() / 60000 - started / 60);
  if (!started || min < 0) return '';
  return min < 60 ? `Live for ${min} min` : `Live for ${Math.floor(min / 60)} h ${min % 60} min`;
}
let noticeTimer;
function notice(text, ms = 7000, action) {
  const box = $('notice');
  // An open preview or a full-screen wall hides everything outside itself, so the notice goes inside.
  (($('preview').open && $('preview')) || (facts.open && facts) || document.fullscreenElement || document.body).append(box);
  box.replaceChildren(text, ...(action ? [action] : []));
  box.style.setProperty('--bar', `${document.querySelector('.bar').offsetHeight}px`);
  box.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    if (box.contains(document.activeElement)) focusKey('add');
    box.hidden = true;
  }, ms);
}
async function api(path, signal) {
  const reply = await fetch(path, { signal });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Roomwall did not answer. Try again in a minute.');
  return data;
}
/* The states of these rooms, asked nine at a time. A room without an answer is left out, so its last known
   state stays; the next check is a minute away. */
async function askStates(rooms) {
  const got = [];
  for (let i = 0; i < rooms.length; i += 9) {
    try { got.push(...Object.entries(await api(`/api/status?names=${rooms.slice(i, i + 9).map((r) => r.name).join(',')}`))); } catch { /* see above */ }
  }
  return got;
}
/* Chaturbate's player saves one sound setting per web address and applies it to every stream it opens there.
   So the streams with sound use the main address, and the silent ones use the German address, which
   shows the same video and cannot change that setting. Without the autoplay permission they cannot start loud. */
function player(name, loud) {
  if (covered || document.hidden) return '';     // it starts when the sheet goes away or the tab is in front again
  const q = new URLSearchParams({ bgcolor: 'black', embed_video_only: 1, disable_overlay: 1, mobileRedirect: 'never' });
  if (!loud) q.set('disable_sound', 1);
  return h('iframe', {
    loading: 'lazy',     // on a long wall, a video starts when it comes near the window
    src: `${loud ? SITE : SILENT_SITE}/embed/${encodeURIComponent(name)}/?${q}`, title: `${name}, live video`,
    // Without the top-navigation and pop-up permissions, a click in the player cannot replace this page or open tabs.
    sandbox: 'allow-scripts allow-same-origin allow-presentation', scrolling: 'no', class: loud ? 'loud' : 'quiet', tabindex: loud ? null : -1,
    allow: `${loud ? 'autoplay; ' : ''}fullscreen; encrypted-media; picture-in-picture`, referrerpolicy: 'no-referrer',
  });
}
/* Chaturbate replaces each thumbnail about every 15 seconds at the same address, so asking again with a new
   number on the end brings the new one. Only pictures on screen are asked for, and none behind an open preview. */
const newest = new Map();        // picture address without its number -> the last address that loaded
const plain = (url) => url.split('?')[0];
function refreshPictures() {
  if (document.hidden || covered || $('preview').open) return;
  const onScreen = [...document.querySelectorAll('img.thumb')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && !el.closest('.away');
  });
  const stamp = Math.floor(Date.now() / 1000);
  for (const key of new Set(onScreen.map((el) => plain(el.src)))) {
    const next = new Image();
    next.referrerPolicy = 'no-referrer';
    next.onload = () => {          // swap after the new picture has loaded, so a card never flashes empty
      newest.set(key, next.src);
      document.querySelectorAll('img.thumb').forEach((el) => { if (plain(el.src) === key) el.src = next.src; });
    };
    next.src = `${key}?${stamp}`;
  }
}
const picture = (room, alt = '') => (room.img ? h('img', { class: 'thumb', src: newest.get(plain(room.img)) || room.img, alt, loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span', { class: 'nopic' }));

/* ---------- the wall's picks ---------- */
const at = (name) => S.wall.findIndex((r) => r.name === name);

function add(room) {
  if (swapAt != null) {
    const old = S.wall[swapAt];
    if (old) sound.delete(old.name);
    if (old) states.delete(old.name);
    S.wall[swapAt] = room;
    swapAt = null;
    openDrawer(false);
  } else S.wall.push(room);
  changed();
  warnOnce();
}
function warnOnce() {
  const text = manyText();
  if (text) notice(text, 12000);
}
function manyText() {
  if (S.wall.length <= MANY || S.toldMany) return '';
  S.toldMany = true; save();
  return `More than ${MANY} videos use a lot of data and battery. If they stutter, take some off.`;
}
/* The browser script in browser/ opens #add=name,name to put those rooms on the wall. Only the names are known then;
   the wall asks for the rest. */
function takeSent() {
  const sent = new URLSearchParams(location.hash.slice(1)).get('add');
  if (sent == null) return;
  history.replaceState(null, '', '#wall');
  const names = [...new Set(sent.toLowerCase().split(','))].filter((n) => /^[a-z0-9_]{1,60}$/.test(n));
  const unseen = names.filter((n) => at(n) < 0), fresh = unseen.slice(0, SENT_MAX), left = unseen.length - fresh.length;
  S.wall.push(...fresh.map((name) => ({ name, tags: [], img: `https://thumb.live.mmcdn.com/riw/${name}.jpg` })));
  if (!names.length) return ['No room name came with that address.'];
  if (!fresh.length) return [names.length === 1 ? `${names[0]} is already on your wall.` : 'Those rooms are already on your wall.'];
  const text = [`${fresh.length === 1 ? fresh[0] : `${fresh.length} rooms`} added to your wall.`, left && `${left} more did not fit in one go.`, manyText()].filter(Boolean).join(' ');
  // Any link can bring rooms, so they come off again with one press.
  return [text, 15000, button('Undo', null, 'small', () => { fresh.filter((n) => at(n) >= 0).forEach(remove); $('notice').hidden = true; })];
}
function remove(name) {
  const i = at(name);
  if (i < 0) return;
  S.wall.splice(i, 1);
  sound.delete(name);
  if (swapAt != null) { swapAt = null; if (view === 'wall') drawDrawer(); }
  states.delete(name);
  changed();
}
function clearWall(e) {
  const before = { wall: S.wall, sound: [...sound], states: new Map(states) };
  S.wall = []; sound.clear(); swapAt = null; states.clear();
  if (!$('drawer').hidden) drawDrawer();
  if ($('booth').matches(':popover-open')) $('booth').hidePopover();     // it can lie over the Undo button
  changed();
  notice(`${before.wall.length === 1 ? '1 stream' : `${before.wall.length} streams`} taken off the wall.`, 15000, button('Undo', null, 'small', () => {
    // Streams added since then stay.
    S.wall = [...before.wall, ...S.wall.filter((r) => !before.wall.some((o) => o.name === r.name))];
    swapAt = null;
    for (const [name, st] of before.states) if (!states.has(name)) states.set(name, st);
    if (view === 'wall' && !sound.size) before.sound.filter((n) => at(n) >= 0).forEach((n) => sound.add(n));
    $('notice').hidden = true;
    if (!$('drawer').hidden) drawDrawer();
    changed();
    checkStates();
    focusKey('clear-wall');
  }));
  if (!e.detail) $('notice').querySelector('.btn').focus();     // pressed with the keyboard, and the button is gone now
}
// It stays in place when the wall is empty, so a double click cannot press the button beside it.
const clearButton = (cls) => button('Clear wall', 'bin', cls, clearWall, { key: 'clear-wall', disabled: !S.wall.length, 'aria-label': 'Clear wall', title: 'Take every stream off the wall' });
function trade(i, j) {
  [S.wall[i], S.wall[j]] = [S.wall[j], S.wall[i]];
  if (swapAt === i) swapAt = j; else if (swapAt === j) swapAt = i;
  changed();
}
/* Each stream's sound goes on or off by itself, so several can be heard at once. No name turns every sound off. */
const drawSound = () => { drawTools(); drawFoot(); drawBooth(); drawWall(); };   // every place that shows a speaker
/* One button for the whole wall: with any sound on it turns every sound off, and with none on it turns every live stream's sound on. */
function soundAll() {
  if (sound.size) return setSound(null);
  S.wall.forEach((r) => { const st = states.get(r.name); if (!st || st.status === 'public') sound.add(r.name); });
  drawSound();
}
function setSound(name, on = true) {
  if (!name) sound.clear(); else if (on) sound.add(name); else sound.delete(name);
  drawSound();
  if (!name || !on || S.tipped) return;
  S.tipped = true; save();
  notice(`If ${name} stays silent, press the speaker at the bottom left of its video once. Chaturbate remembers that for the next streams.`, 14000);
}
function changed() { save(); draw(); }
function draw() {
  $('count').textContent = S.wall.length;
  document.querySelectorAll('[data-add]').forEach(syncAdd);
  drawPanel(); drawTools(); drawFoot(); drawWall(); drawBooth();
}

const spotlit = () => S.wallSize === 'spotlight';
const wallSize = () => (phone.matches && S.wallSize === 'small' ? 'medium' : S.wallSize);   // a phone is too narrow for Small
// For Fit: the number of streams in a row, from 1 to all of them, that gives the widest video.
function widestRow(n, width) {
  let best = 1;
  for (let cols = 2; cols <= n; cols++) if (width(cols) > width(best)) best = cols;
  return best;
}
const sizeSwitch = () => segments('Video size', WALL_SIZES.filter(([v]) => !phone.matches || v !== 'small'), wallSize(), (v) => { S.wallSize = v; changed(); });

function drawPanel() {
  const minis = Array.from({ length: Math.max(S.wall.length, 4) }, (_, i) => (S.wall[i] ? h('div', { class: 'mini' }, picture(S.wall[i])) : h('div', { class: 'mini hole' })));
  const map = spotlit()
    ? h('div', { class: 'map', 'aria-hidden': 'true' }, h('div', { class: 'map-top' }, minis[0], h('div', { class: 'lines' }, h('i'), h('i'), h('i'), h('i'))), h('div', { class: 'map-row', style: `--n:${smallCols(minis.length - 1, 1200)}` }, minis.slice(1)))
    : h('div', { class: 'map', 'aria-hidden': 'true' }, h('div', { class: 'map-row', style: `--n:${IN_A_ROW[S.wallSize] || widestRow(minis.length, (cols) => Math.min(innerWidth / cols, innerHeight / Math.ceil(minis.length / cols) * 16 / 9))}` }, minis));
  rebuild($('picked'),
    h('div', { class: 'split' }, h('h2', {}, 'Your wall'), clearButton('line small')),
    sizeSwitch(), map,
    S.wall.length ? h('ol', { class: 'picks' }, S.wall.map((r, i) => h('li', {},
      h('div', { class: 'mini' }, picture(r)), h('span', { class: 'name' }, r.name),
      i ? iconButton('up', `Move ${r.name} up`, () => trade(i, i - 1), { key: `up-${r.name}` }) : spotlit() && h('span', { class: 'soft' }, 'Spotlight'),
      iconButton('x', `Take ${r.name} off the wall`, () => remove(r.name), { key: `x-${r.name}` }))))
      : h('p', { class: 'soft' }, 'Your wall is lonely. Press the heart on anyone you like.'),
    S.wall.length > 0 && h('a', { class: 'btn pick big', href: '#wall' }, 'Open wall'));
}

/* ---------- favourites ---------- */
const isFave = (name) => S.faves.some((r) => r.name === name);
const isLive = (r) => faveStates.get(r.name)?.status === 'public';
const liveFaves = () => S.faves.filter(isLive).sort((a, b) => faveStates.get(b.name).viewers - faveStates.get(a.name).viewers);
function toggleFave(room) {
  if (isFave(room.name)) { S.faves = S.faves.filter((r) => r.name !== room.name); faveStates.delete(room.name); }
  else if (S.faves.length >= FAVES_MAX) return notice(`You have ${FAVES_MAX} favourites, which is the most Roomwall keeps. Remove one first.`);
  else { S.faves.push(room); checkFaves(); }
  save();
  document.querySelectorAll('[data-fave]').forEach(syncFave);
  drawFaves();
}
function syncFave(b) {
  const on = isFave(b.dataset.fave), label = `${on ? 'Remove' : 'Save'} ${b.dataset.fave} ${on ? 'from' : 'to'} favourites`;
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', label);
  b.title = label;
}
function faveButton(room) {
  const b = iconButton('star', '', () => toggleFave(room), { class: 'ib star', 'data-fave': room.name, key: `fave-${room.name}` });
  syncFave(b);
  return b;
}
function wallFaves() {
  const waiting = liveFaves().filter((r) => at(r.name) < 0);
  if (!waiting.length) return notice(liveFaves().length ? 'Every live favourite is already on the wall.' : 'None of your favourites is live right now.');
  S.wall.push(...waiting);
  changed();
  warnOnce();
}
function drawFaves() {
  $('faves').hidden = !S.faves.length;
  const live = liveFaves(), rest = S.faves.filter((r) => !isLive(r));
  rebuild($('faves'),
    h('div', { class: 'split' }, h('div', {}, h('h2', {}, 'Your favourites'), h('p', { class: 'soft' }, `${live.length} of ${S.faves.length} live now`)),
      button('Put live ones on wall', 'heart', 'pick', wallFaves, { key: 'wall-faves' })),
    h('ul', { class: 'fave-row' }, [...live, ...rest].map((r) => {
      const st = faveStates.get(r.name), on = isLive(r);
      return h('li', { class: on ? 'fave' : 'fave away' },
        h('button', { type: 'button', class: 'pic', disabled: !on, 'aria-label': `Preview ${r.name}`, onclick: () => preview(r, () => live) }, picture(r)), faveButton(r),
        h('strong', { class: 'name', title: r.name }, r.name),
        h('span', { class: 'soft' }, !st ? 'Checking…' : on ? `${num(st.viewers)} watching` : notLive(st.status)),
        on && addButton(r));
    })));
  $('faves').querySelectorAll('[data-add]').forEach(syncAdd);
}
async function checkFaves() {
  if (view !== 'browse' || document.hidden) return;
  for (const [name, now] of await askStates(S.faves)) if (isFave(name)) faveStates.set(name, now);
  drawFaves();
}

/* ---------- filters and the room list ---------- */
const activeFilters = () => [
  ...S.genders.map((g) => [CATEGORIES.find(([v]) => v === g)?.[1], () => { S.genders = S.genders.filter((x) => x !== g); }]),
  S.region && [REGIONS.find(([v]) => v === S.region)?.[1], () => { S.region = ''; }],
  S.least > 0 && [`${num(S.least)} or more watching`, () => { S.least = 0; }],
  ...S.tags.map((t) => [`#${t}`, () => { S.tags = S.tags.filter((x) => x !== t); }]),
  S.fresh && ['New rooms only', () => { S.fresh = false; }],
].filter(Boolean);
function filtersChanged(redrawForm = true) { save(); drawFilters(redrawForm); loadRooms(); }
function clearFilters() { Object.assign(S, structuredClone(NO_FILTERS)); filtersChanged(); }

const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
function tick(label, key, on, onchange) {
  return h('label', { class: 'tick' }, h('input', { type: 'checkbox', key, checked: on, onchange: (e) => onchange(e.target.checked) }), label);
}
/* The Tag field: up to four tags, chosen from the ones in use. The form stays in place while the tags change, so
   no click or focus is lost. */
let tagsInUse = null;     // [tag, live rooms] of every tag, most used first; asked for when the field is first used
let tagFields = 0;
const cleanTag = (text) => text.trim().replace(/^#/, '').replace(/[^\p{L}\p{N}_-]/gu, '').toLowerCase().slice(0, 40);
function seenTags() {      // the tags of the rooms on the page stand in until the full list arrives
  const count = new Map();
  for (const r of feed.rooms) for (const t of r.tags) count.set(t, (count.get(t) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([t]) => [t]);
}
function tagMatches(text) {
  const all = (tagsInUse?.length ? tagsInUse : seenTags()).filter(([t]) => !S.tags.includes(t));
  return [...all.filter(([t]) => t.startsWith(text)), ...all.filter(([t]) => t.indexOf(text) > 0)];
}
function tagField() {
  const id = `tags-${++tagFields}`, picked = h('div', { class: 'tags-on' });
  const list = h('ul', { id, class: 'suggest', role: 'listbox', 'aria-label': 'Tags in use', hidden: true, onpointerdown: (e) => e.preventDefault() });
  let active = -1;
  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = (i) => {
    const options = [...list.querySelectorAll('[role=option]')];
    if (!options.length) return;
    active = (i + options.length) % options.length;
    options.forEach((o, n) => o.setAttribute('aria-selected', String(n === active)));
    input.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    if (!tagsInUse) {
      tagsInUse = [];
      api('/api/tags').then((d) => {
        const was = list.children[active]?.firstChild.textContent;
        tagsInUse = d.tags;
        if (list.hidden) return;
        open();
        if (was) mark(Math.max(0, [...list.children].findIndex((o) => o.firstChild.textContent === was)));
      }, () => { tagsInUse = null; });
    }
    const text = cleanTag(input.value), hits = tagMatches(text).slice(0, 100);     // the list scrolls
    list.replaceChildren(...hits.map(([t, rooms], i) => h('li', { id: `${id}-${i}`, role: 'option', 'aria-selected': 'false', onclick: () => add(t) }, h('span', {}, `#${t}`), rooms > 0 && h('span', { class: 'soft' }, `${num(rooms)} live`))));
    if (!hits.length) list.append(h('li', { class: 'none', role: 'presentation' }, !text ? 'No tags to show yet.' : tagsInUse?.length ? `No live room uses #${text} now. Press Enter to add it anyway.` : `Press Enter to add #${text}.`));
    list.hidden = false; active = -1;
    list.scrollIntoView({ block: 'nearest' });     // the Theatre menu and a phone may have no room left below the field
    input.setAttribute('aria-expanded', 'true'); input.removeAttribute('aria-activedescendant');
  };
  const draw = () => {
    const full = S.tags.length >= TAGS_MAX;
    picked.replaceChildren(...S.tags.map((t) => h('button', { type: 'button', class: 'chip', 'aria-label': `Remove tag ${t}`, onclick: () => change(S.tags.filter((x) => x !== t)) }, `#${t}`, icon('x', 16))),
      ...(S.tags.length > 1 ? [button('Clear tags', null, 'line small', () => change([]))] : []));
    picked.hidden = !S.tags.length;
    input.disabled = full;
    input.placeholder = full ? `${TAGS_MAX} tags is the most` : S.tags.length ? 'Add another tag' : 'Type a tag';
  };
  const change = (now) => { S.tags = now; filtersChanged(false); draw(); if (!touch.matches) (input.disabled ? [...picked.querySelectorAll('.chip')].pop() : input).focus(); };
  const add = (t) => { input.value = ''; close(); change([...S.tags, t]); };
  // Text that is only part of a tag waits for a choice, because the site finds nothing for it.
  const whole = (text) => { const hits = tagMatches(text); return text && !S.tags.includes(text) && (!hits.length || hits.some(([t]) => t === text)); };
  const input = h('input', { type: 'text', key: 'tag', role: 'combobox', 'aria-label': 'Tag', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id,
    maxlength: 41, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false',
    oninput: open, onclick: () => { if (list.hidden) open(); },
    onkeydown: (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) open();
        mark(active < 0 && e.key === 'ArrowUp' ? -1 : active + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Escape' && !list.hidden) {
        e.preventDefault(); e.stopPropagation(); close();     // the first Escape closes only the list
      } else if (e.key === 'Enter') {
        e.preventDefault();       // after the last tag the focus moves to a button, which this key would press
        const text = cleanTag(input.value);
        if (active < 0 && S.tags.includes(text)) { input.value = ''; close(); return; }
        const hit = active >= 0 ? list.children[active].firstChild.textContent.slice(1) : whole(text) ? text : text && tagMatches(text)[0]?.[0];
        if (hit) add(hit);
      }
    },
    onblur: () => {
      const text = cleanTag(input.value), ready = whole(text);
      if (ready) { input.value = ''; S.tags = [...S.tags, text]; }
      // The press that took the focus away is still going on. Moving the form under it would lose the click.
      setTimeout(() => { if (ready) { if (feed.tags !== S.tags) filtersChanged(false); draw(); } if (document.activeElement !== input) close(); }, 250);
    } });
  draw();
  return h('div', { class: 'field', role: 'group', 'aria-label': 'Tags' }, h('span', {}, 'Tags'), picked, input, list,
    h('span', { class: 'soft' }, `Pick up to ${TAGS_MAX}. Best matches come first.`));
}
function filterForm() {
  return [
    h('div', { class: 'split' }, h('h2', {}, 'Filters'), button('Clear all', null, 'line small', clearFilters, { key: 'clear' })),
    CATEGORIES.length > 1 && h('fieldset', {}, h('legend', {}, 'Category'), CATEGORIES.map(([v, t]) => tick(t, `g-${v}`, S.genders.includes(v), (on) => {
      S.genders = on ? [...S.genders, v] : S.genders.filter((x) => x !== v); filtersChanged(); }))),
    field('Region', select('Region', REGIONS, S.region, (v) => { S.region = v; filtersChanged(); }, { key: 'region' })),
    field('Watching now', select('Watching now', LEAST, S.least, (v) => { S.least = Number(v); filtersChanged(); }, { key: 'least' })),
    tick('New rooms only', 'fresh', S.fresh, (on) => { S.fresh = on; filtersChanged(); }),
    tagField(),
    filtersDone(),     // shown only where the filters open and close
  ];
}
let typing;
/* A search ends when you change the page or open the wall's list again. The filters and the sort stay. */
function endSearch() {
  if (!S.q) return;
  clearTimeout(typing); request?.abort();
  S.q = ''; feed = emptyFeed();
}
/* Usernames that fit the typed text: favourites, the wall and the rooms the search has found so far. */
function nameMatches(text) {
  const rooms = new Map([...S.faves, ...S.wall, ...feed.rooms].map((r) => [r.name, r]));
  const all = [...rooms.values()].filter((r) => r.name.toLowerCase().includes(text));
  return all.sort((a, b) => b.name.toLowerCase().startsWith(text) - a.name.toLowerCase().startsWith(text));
}
let searchFields = 0, refreshSearch = () => {};
function searchBox(label) {
  const id = `search-${++searchFields}`;
  const list = h('ul', { id, class: 'suggest', role: 'listbox', 'aria-label': 'Matching tags and usernames', hidden: true, onpointerdown: (e) => e.preventDefault() });
  let active = -1;
  const options = () => [...list.children];
  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = (i) => {
    const all = options();
    if (!all.length) return;
    active = (i + all.length) % all.length;
    all.forEach((o, n) => o.setAttribute('aria-selected', String(n === active)));
    input.setAttribute('aria-activedescendant', all[active].id);
    all[active].scrollIntoView({ block: 'nearest' });
  };
  const chosen = () => { clearTimeout(typing); settled = true; input.value = S.q; close(); if (touch.matches) input.blur(); };
  const pickTag = (t) => { S.q = ''; S.tags = [...S.tags, t]; chosen(); filtersChanged(); };
  const pickName = (name) => { S.q = name; chosen(); save(); loadRooms(); };
  const open = () => {
    if (!input.isConnected) return;
    const text = cleanTag(input.value), was = options()[active]?.dataset.pick;
    if (!text || /chaturbate\.com\//i.test(input.value)) return close();
    if (!tagsInUse) {
      tagsInUse = [];
      api('/api/tags').then((d) => { tagsInUse = d.tags; refreshSearch(); }, () => { tagsInUse = null; });
    }
    const tags = S.tags.length < TAGS_MAX ? tagMatches(text).slice(0, 6) : [];
    const row = (pick, note, onclick) => h('li', { role: 'option', 'aria-selected': 'false', 'data-pick': pick, onclick }, h('span', {}, pick), h('span', { class: 'soft' }, note));
    list.replaceChildren(
      ...tags.map(([t, rooms]) => row(`#${t}`, rooms > 0 ? `Tag, ${num(rooms)} rooms` : 'Tag', () => pickTag(t))),
      ...nameMatches(text).slice(0, 6).map((r) => row(r.name, 'Username', () => pickName(r.name))));
    options().forEach((o, i) => { o.id = `${id}-${i}`; });
    if (!list.children.length) return close();
    list.hidden = false; active = -1;
    input.setAttribute('aria-expanded', 'true'); input.removeAttribute('aria-activedescendant');
    const again = was ? options().findIndex((o) => o.dataset.pick === was) : -1;
    if (again >= 0) mark(again);
  };
  const input = h('input', { type: 'search', key: 'q', role: 'combobox', 'aria-label': 'Search streams', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id,
    placeholder: label, value: S.q, maxlength: 80, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false',
    oninput: () => {
      S.q = input.value; clearTimeout(typing); typing = setTimeout(() => { save(); loadRooms(); }, 450);
      refreshSearch = () => { if (!list.hidden || (document.activeElement === input && S.q === input.value && !settled)) open(); };
      settled = false; open();
    },
    onclick: () => { if (list.hidden) open(); },
    onkeydown: (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) open();
        mark(active < 0 && e.key === 'ArrowUp' ? -1 : active + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Escape' && !list.hidden) {
        e.preventDefault(); e.stopPropagation(); settled = true; close();
      } else if (e.key === 'Enter') {
        if (active >= 0) { e.preventDefault(); options()[active].click(); } else { settled = true; close(); }
      }
    },
    onblur: () => { settled = true; close(); } });
  let settled = true;      // the list stays shut after a choice, Enter or Escape, until more is typed
  return h('div', { class: 'searching' }, h('div', { class: 'searchbox' }, icon('search'), input), list);
}
const sortSelect = () => select('Sort streams', SORTS, S.sort, (v) => { S.sort = v; feed.order = []; save(); drawFilters(); drawFeed(); }, { key: 'sort' });
const filterToggle = () => button(filtersOpen ? 'Close filters' : activeFilters().length ? `Filters: ${activeFilters().length} on` : 'Filters', filtersOpen ? 'x' : 'sliders', 'line', () => { filtersOpen = !filtersOpen; drawFilters(); }, { key: 'toggle', 'aria-expanded': String(filtersOpen) });
const filtersDone = () => button('Done', null, 'pick filters-done', () => { filtersOpen = false; drawFilters(); document.querySelector('[data-key=toggle]')?.scrollIntoView({ block: 'nearest' }); }, { key: 'done' });

const theatreButton = (label) => button(label, 'rows', `line${label ? '' : ' bare'}`, () => setTheatre(true), { key: 'theatre', 'aria-label': 'Theatre mode', title: `Only the ${view === 'wall' ? 'videos' : 'room pictures'}, across the whole window` });

function drawFilters(redrawForm = true) {
  if (redrawForm) { rebuild($('rail'), filterForm()); drawBooth(); }
  $('rail').classList.toggle('open', filtersOpen);
  rebuild($('phone-row'), filterToggle(), sortSelect(), theatreButton(''));
  rebuild($('chips'), activeFilters().map(([t, drop], i) => h('button', { type: 'button', class: 'chip', 'aria-label': `Remove filter ${t}`, onclick: () => {
    drop(); filtersChanged();
    const left = $('chips').querySelectorAll('.chip');
    (left[Math.min(i, left.length - 1)] || $('chips').querySelector('select')).focus();
  } }, t, icon('x', 16))),
    h('div', { class: 'sort' }, h('span', { class: 'soft' }, 'Sort by'), sortSelect(), theatreButton('Theatre mode')));
  if (drawer.filters) {
    rebuild(drawer.row, filterToggle(), sortSelect());
    if (redrawForm) rebuild(drawer.filters, filtersOpen ? filterForm() : []);
  }
}

/* A pasted room link searches for that room. */
const query = () => (S.q.match(/chaturbate\.com\/(?:[a-z]{2}\/)?([a-z0-9_]+)/i)?.[1] || S.q).trim();
/* What to ask the site for, in order. It lists only rooms that carry every tag asked for. So with several tags, ask
   for all of them, then for each two, then for each one; the rooms of one stage are read before the next begins. */
function tagStages(tags) {
  const step = (...some) => ({ tag: some.join(','), next: 0 });
  if (tags.length < 2) return [[step(...tags)]];
  const pairs = tags.flatMap((a, i) => tags.slice(i + 1).map((b) => step(a, b)));
  return [...(tags.length > 2 ? [[step(...tags)]] : []), pairs, tags.map((t) => step(t))];
}
/* The list holds live rooms only. A search for a room's full name also asks for that one room, so an offline room can
   be saved as a favourite. Chaturbate finds offline rooms by their full name only. */
async function findNamed(mine) {
  const name = query().toLowerCase();
  if (!/^[a-z0-9_]{1,60}$/.test(name)) return;
  const st = (await askStates([{ name }]))[0]?.[1];
  if (!st || st.status === 'missing' || feed !== mine) return;
  const live = st.status === 'public', text = live ? '' : notLive(st.status);
  // A favourite keeps what is saved here, so the numbers of a room that is not live are left out.
  const room = { name, tags: [], img: `https://thumb.live.mmcdn.com/riw/${name}.jpg`, ...(live && { viewers: st.viewers, subject: st.subject }) };
  feed.named = { room, card: card(room, text, () => [room]), text };
  drawFeed();
}
const shared = (room) => S.tags.filter((t) => room.tags.includes(t));
async function loadRooms(more = false) {
  request?.abort();
  const mine = request = new AbortController();
  if (!more) { feed = emptyFeed(); findNamed(feed); }
  Object.assign(feed, { loading: true, error: '' });
  drawFeed();
  try {
    const seen = new Set(feed.rooms.map((r) => r.name));
    const start = seen.size;
    // A viewer limit can empty most of a page, so read up to three pages for one press.
    const many = S.tags.length > 1;
    if (many && !more) feed.matched = false;
    for (let round = 0; round < 3 && feed.next != null && feed.rooms.length < start + (many ? 40 : 12); round++) {
      const unread = (stage) => stage.filter((s) => s.next != null);
      await Promise.all(unread(feed.stages.find((stage) => unread(stage).length)).map(async (step) => {
        const p = new URLSearchParams({ q: query(), genders: S.genders.join(','), region: S.region, tag: step.tag, new: S.fresh, least: S.least, offset: step.next });
        const d = await api(`/api/rooms?${p}`, mine.signal);
        for (const r of d.rooms) if (!seen.has(r.name)) { seen.add(r.name); feed.rooms.push(r); }
        if (!step.next) feed.matched = many ? feed.matched || d.matched : d.matched;
        step.next = d.next; feed.total = many ? null : d.total; feed.locked += d.locked;
      }));
      feed.next = feed.stages.some((stage) => unread(stage).length) ? 1 : null;
    }
    // With several tags, a page can hold only rooms from an earlier stage. The next page may still bring new ones.
    feed.grew = feed.rooms.length > start || (many && !S.least && feed.next != null);
  } catch (e) {
    if (mine.signal.aborted) return;
    feed.error = e instanceof TypeError ? 'The Roomwall server did not answer. Check the connection and try again.' : e.message;
  }
  feed.loading = false;
  drawFeed();
  refreshSearch();
  fillTheatre();
}
const ORDER = { watched: (a, b) => b.viewers - a.viewers, started: (a, b) => (b.started || 0) - (a.started || 0), name: (a, b) => a.name.localeCompare(b.name) };

function syncAdd(b) {
  const on = at(b.dataset.add) >= 0, short = 'short' in b.dataset;
  b.className = `btn ${on ? 'on' : ''}`;
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? `Take ${b.dataset.add} off the wall` : `Add ${b.dataset.add} to the wall`);
  const face = String(on);
  if (b.dataset.face !== face) b.replaceChildren(icon(on ? 'loved' : 'heart'), h('span', {}, on ? 'On wall' : short ? 'Add' : 'Add to wall'));
  b.dataset.face = face;
  b.closest('.card')?.classList.toggle('on', on);
  const row = b.closest('.found');
  if (row) row.hidden = on;
}
function addButton(room, short) {
  const b = h('button', { type: 'button', 'data-add': room.name, 'data-short': short || null, onclick: () => {
    if (at(room.name) >= 0) remove(room.name); else add(room);
    // An added room leaves the side list, so keyboard focus moves to the next one.
    const row = b.closest('.found');
    if (row?.hidden && row.isConnected) [...drawer.list.querySelectorAll('.found:not([hidden]) [data-add]')].find((x) => row.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)?.focus();
  } });
  return b;
}
// With several tags chosen, the ones a room carries stand first and stand out.
function cardTags(room) {
  const mine = S.tags.length > 1 ? shared(room) : [], rest = room.tags.filter((t) => !mine.includes(t)).slice(0, Math.max(0, 3 - mine.length));
  return [...mine.map((t) => h('b', {}, `#${t}`)), ...rest.map((t) => `#${t}`)].flatMap((t, i) => (i ? [' ', t] : [t]));
}
// With a text in `off` the room is not live: the card says so, and only its star can be pressed.
function card(room, off = '', list = inFeed) {
  return h('article', { class: off ? 'card away' : 'card' },
    h('button', { type: 'button', class: 'pic', disabled: !!off, 'aria-label': `Preview ${room.name}`, onclick: () => preview(room, list) }, picture(room), room.isNew && h('span', { class: 'flag' }, 'New')), faveButton(room),
    h('div', { class: 'card-body' },
      h('div', { class: 'split' }, h('h3', { title: room.name }, room.name), !off && h('span', { class: 'soft nowrap' }, num(room.viewers), h('span', { class: 'wide' }, ' watching'))),
      off ? h('p', { class: 'soft' }, off) : h('p', { class: 'soft tags' }, room.tags.length ? cardTags(room) : '\u00a0'),
      !off && addButton(room)));
}
function found(room) {
  return h('li', { class: 'found' },
    h('button', { type: 'button', class: 'pic', 'aria-label': `Preview ${room.name}`, onclick: () => preview(room, notOnWall) }, picture(room)),
    h('div', { class: 'who' }, h('strong', { title: room.name }, room.name), h('span', { class: 'soft' }, `${num(room.viewers)} watching`)), addButton(room, true));
}
function drawFeed() {
  const order = ORDER[S.sort] || ORDER.watched;
  // Theatre mode loads more while you scroll, the preview while you step, and several tags are read as several lists.
  // New rooms then go to the end, so nothing you look at moves and the next room is always a new one.
  const many = S.tags.length > 1;
  const place = new Map(many || inBrowseTheatre() || shown ? feed.order.map((r, i) => [r.name, i]) : []);
  const spot = (r) => place.get(r.name) ?? place.size;
  const best = (a, b) => (many ? shared(b).length - shared(a).length : 0);
  const rooms = [...feed.rooms].sort((a, b) => spot(a) - spot(b) || best(a, b) || order(a, b));
  feed.order = rooms;
  const count = feed.rooms.length;
  const all = many && feed.rooms.filter((r) => shared(r).length === S.tags.length).length, them = S.tags.length === 2 ? 'both tags' : `all ${S.tags.length} tags`;
  const named = view === 'browse' && feed.named && !feed.rooms.some((r) => r.name === feed.named.room.name) ? feed.named : null;
  const summary = feed.error ? feed.error
    : feed.loading && !count ? 'Seeing who’s on…'
      : !count && named ? (named.text ? `${named.room.name} is not live now. Press the star to save the room as a favourite.` : `${named.room.name} is live now. No other live stream matches.`)
      : !count ? 'No live stream matches. Remove a filter or change the search.'
        : [!feed.matched && (!named ? `No live stream matches “${query()}”. Chaturbate suggests these instead.`
          : named.text ? `${named.room.name} is not live now. Press the star to save the room as a favourite. Chaturbate suggests the live rooms below.`
            : 'The room you searched for comes first. Chaturbate suggests the others.'),
          many ? `${num(count)} streams shown, best match first. ${all ? `${num(all)} ${all === 1 ? 'has' : 'have'} ${them}.` : `No stream has ${them}.`}`
            : feed.total == null ? `${num(count)} streams shown.` : `${num(count)} of ${num(Math.max(feed.total, count))} live streams shown.`,
          S.sort !== 'watched' && feed.next != null && 'Sorting covers the streams shown so far.',
          feed.locked > 0 && (many ? 'Rooms that need a password are left out.' : `${feed.locked} left out because they need a password.`)].filter(Boolean).join(' ');
  const more = feed.error ? button('Try again', null, 'line', () => loadRooms(count > 0), { key: 'more' })
    : feed.next != null && count > 0 && button(feed.loading ? 'Loading…' : 'Show more', null, 'line', () => { if (!feed.loading) loadRooms(true); }, { key: 'more' });
  if (view === 'browse') {
    $('summary').textContent = summary;
    $('summary').classList.toggle('bad', !!feed.error);
    $('named').hidden = !named;
    if ($('named').firstChild !== (named?.card ?? null)) $('named').replaceChildren(...(named ? [named.card] : []));
    for (const r of rooms) if (!feed.cards.has(r.name)) feed.cards.set(r.name, card(r));
    const box = $('cards'), cards = rooms.map((r) => feed.cards.get(r.name));
    if ([...box.children].every((c, i) => c === cards[i])) box.append(...cards.slice(box.children.length));   // keeps the focus
    else box.replaceChildren(...cards);
    rebuild($('more'), more);
    fitCards();
  } else if (drawer.list) {
    drawer.summary.textContent = summary;
    drawer.list.replaceChildren(...rooms.map(found));
    rebuild(drawer.more, more);
  }
  document.querySelectorAll('[data-add]').forEach(syncAdd);
  syncArrows();
}

/* ---------- Theatre mode: nothing but the pictures on Browse, or the videos on the wall ---------- */
const inBrowseTheatre = () => S.theatre && view === 'browse';
function setTheatre(on) {
  S.theatre = on; save();
  if ($('booth').matches(':popover-open')) $('booth').hidePopover();
  if (!on && document.fullscreenElement) document.exitFullscreen();
  if (!on && view === 'browse') { $('search').replaceChildren(searchBox('Room name, topic or tag')); drawFilters(); }
  drawTheatre();
  if (view === 'browse') drawFeed(); else drawWall();
  scrollTo(0, 0);
  if (on) $('corner').focus();
  else [...document.querySelectorAll('[data-key=theatre]')].find((b) => b.offsetParent)?.focus();
  if (on && !S.toldTheatre) {
    S.toldTheatre = true; save();
    const what = view === 'wall' ? 'video' : 'picture';
    notice(`${!touch.matches ? `Point at a ${what} for its name and buttons.` : view === 'wall' ? 'Tap a video for its name and buttons.' : 'Tap a picture to open it.'} The round button at the bottom right holds the settings and the way out. Drag it anywhere you like.`, 9000);
  }
}
function drawTheatre() {
  document.body.classList.toggle('theatre', S.theatre);
  document.body.dataset.size = S.size;
  fit(); drawBooth(); placeCorner(); wake(); fillTheatre();
}
function drawBooth() {
  if (!S.theatre) return;
  const sized = (control) => h('div', { class: 'field' }, h('span', { 'aria-hidden': 'true' }, control.getAttribute('aria-label')), control);
  rebuild($('booth'), h('h2', {}, 'Theatre mode'), ...(view === 'wall' ? [
    h('a', { class: 'btn pick', href: '#browse', 'data-key': 'browse' }, 'Browse rooms'),
    sized(sizeSwitch()),
    button('Add stream', 'plus', '', () => { $('booth').hidePopover(); pickFor(null); }, { key: 'add' }),
    muteButton(''), fullButton(), clearButton(''), hideButton(),
  ] : [
    S.wall.length > 0 && h('a', { class: 'btn pick', href: '#wall', 'data-key': 'wall' }, `Open wall (${S.wall.length})`),
    searchBox('Room name, topic or tag'),
    sized(segments('Picture size', SIZES, S.size, (v) => { S.size = v; save(); drawTheatre(); })),
    field('Sort by', sortSelect()), filterForm(), hideButton(),
  ]));
}
/* The settings button stays where you drag it. S.spot holds its place as two parts of the free room, from 0 to 1, so it
   also fits after the window turns or changes size. Exit and Hide stand beside it, on the side with more room, or above
   or below it where the window is too narrow. The menu opens where it has the most room. */
const ROUND = 56, EDGE = 8;
function placeCorner() {
  const box = $('corner').parentElement, menu = $('booth'), W = document.documentElement.clientWidth, H = innerHeight;
  const put = (el, css) => Object.assign(el.style, { left: '', right: '', top: '', bottom: '', maxHeight: '', ...css });
  box.classList.toggle('moved', !!S.spot);
  if (!S.spot) { box.classList.remove('first', 'stack'); put(box, {}); put(menu, {}); return; }
  if (!$('corner').offsetWidth) return;      // not on screen, so nothing can be measured
  const x = EDGE + S.spot.x * (W - ROUND - 2 * EDGE), y = EDGE + S.spot.y * (H - ROUND - 2 * EDGE);
  const west = x + ROUND / 2 < W / 2, up = y + ROUND / 2 > H / 2;
  const beside = [...box.querySelectorAll('.leave')].reduce((sum, b) => sum + b.offsetWidth + 10, EDGE);
  const stack = beside > (west ? W - x - ROUND : x), tall = stack ? 2 * (ROUND + 10) : 0;
  box.classList.toggle('stack', stack);
  box.classList.toggle('first', stack ? !up : west);
  box.style.alignItems = stack ? (west ? 'flex-start' : 'flex-end') : '';
  put(box, { ...(west ? { left: `${x}px`, right: 'auto' } : { right: `${W - x - ROUND}px` }), ...(up ? { bottom: `${H - y - ROUND}px` } : { top: `${y}px`, bottom: 'auto' }) });
  const above = y - 24 - (up ? tall : 0), below = H - y - ROUND - 24 - (up ? 0 : tall), wide = Math.min(340, W - 32);
  put(menu, { left: `${Math.max(16, Math.min(W - wide - 16, west ? x : x + ROUND - wide))}px`, right: 'auto',
    ...(above > below ? { top: 'auto', bottom: `${H - 12 - above}px`, maxHeight: `${above}px` } : { top: `${H - 12 - below}px`, bottom: 'auto', maxHeight: `${below}px` }) });
}
function moveCorner(x, y) {
  const part = (at, room) => Math.max(0, Math.min(1, (at - EDGE) / Math.max(1, room - ROUND - 2 * EDGE)));
  S.spot = { x: part(x, document.documentElement.clientWidth), y: part(y, innerHeight) };
  placeCorner();
}
{
  const round = $('corner'), box = round.parentElement;
  // Its place at full size. At rest on a phone it is drawn at half size around the same middle.
  const place = () => { const r = round.getBoundingClientRect(); return { x: (r.left + r.right - ROUND) / 2, y: (r.top + r.bottom - ROUND) / 2 }; };
  let held = null, dropped = 0;
  round.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    dropped = 0;      // a new press is a real one, however soon it comes
    const r = place();
    held = { x: e.clientX, y: e.clientY, dx: e.clientX - r.x, dy: e.clientY - r.y, moving: false };
    round.setPointerCapture(e.pointerId);
  });
  round.addEventListener('pointermove', (e) => {
    if (!held || !round.hasPointerCapture(e.pointerId)) return;
    if (!held.moving && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return;     // a tap may shake a little
    if (!held.moving) {
      held.moving = true; box.classList.add('dragging');
      if ($('booth').matches(':popover-open')) $('booth').hidePopover();
    }
    moveCorner(e.clientX - held.dx, e.clientY - held.dy);
  });
  round.addEventListener('lostpointercapture', () => {
    if (held?.moving) { dropped = Date.now(); box.classList.remove('dragging'); save(); }
    held = null;
  });
  round.addEventListener('click', (e) => { if (Date.now() - dropped < 400) { e.preventDefault(); e.stopPropagation(); } }, true);     // letting go does not open the menu
  round.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
  round.addEventListener('touchmove', (e) => { if (held?.moving && e.cancelable) e.preventDefault(); }, { passive: false });     // else a fast drag counts as a scroll, and the next tap is lost
  // The arrow keys alone scroll the page, so moving the button takes Shift as well.
  round.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (!by || !e.shiftKey) return;
    e.preventDefault();
    const r = place();
    moveCorner(r.x + by[0], r.y + by[1]); save();
  });
}
/* The corner button, and the names on the wall, show for a moment after the mouse, a finger or a key moves. */
let resting, blind = false;
/* On a touch screen the information button on the large stream rests at half size, like the settings button in Theatre. */
let stirring;
function stir() {
  document.body.classList.add('stirred');
  clearTimeout(stirring);
  stirring = setTimeout(() => document.body.classList.remove('stirred'), 3000);
}
function wake(e) {
  if (!S.theatre || (e?.type === 'pointerover' && e.pointerType !== 'mouse')) return;
  if (e?.type === 'pointerdown') {
    // On the wall a tap brings up the name and buttons of the tapped video only. The video with sound keeps its own taps, so its strip comes up with any tap.
    const tile = e.target.closest?.('.tile'), awake = document.body.classList.contains('awake');
    blind = touch.matches && !$('booth').matches(':popover-open') && (tile ? !(tile.classList.contains('shown') || (awake && tile.classList.contains('loud'))) : !awake);
    for (const t of document.querySelectorAll('.tile.shown')) if (t !== tile) t.classList.remove('shown');
    tile?.classList.add('shown');
  } else if (e?.type === 'keydown') blind = false;
  // After Escape closes the menu the button has the keyboard focus, which would keep it on the picture.
  if (e?.type === 'pointermove' && document.activeElement === $('corner') && !$('booth').matches(':popover-open')) $('corner').blur();
  document.body.classList.add('awake');
  clearTimeout(resting);
  resting = setTimeout(() => {
    document.body.classList.remove('awake');
    for (const t of document.querySelectorAll('.tile.shown')) t.classList.remove('shown');
  }, 3000);
}
/* On a touch screen the first tap only brings up the names and buttons. It never presses one that was still hidden. */
addEventListener('click', (e) => {
  if (!blind || !S.theatre) return;
  if (e.target.closest(view === 'browse' ? '#corner, .leave' : '#corner, .strip, .leave') || e.target.classList.contains('screen')) { e.preventDefault(); e.stopPropagation(); }
}, true);
/* Reads the next rooms while the end of the list is less than one window away. */
const canLoadMore = () => !feed.loading && !feed.error && feed.grew && feed.next != null && feed.rooms.length > 0;
function fillTheatre() {
  if (inBrowseTheatre() && canLoadMore() && $('more').getBoundingClientRect().top < innerHeight * 2) loadRooms(true);
}

/* ---------- the preview ---------- */
let heldSound = [];        // the wall streams that wait in silence while a preview is open
let shown = null;          // the open preview: its room, and the list its arrows step through
let starting;
const inFeed = () => feed.order;
const notOnWall = () => feed.order.filter((r) => at(r.name) < 0 || r.name === shown.room.name);

function preview(room, list = inFeed) {
  heldSound = [...sound];
  if (sound.size) setSound(null);
  shown = { room, list, stepped: false };
  drawPreview();
  $('preview').showModal();
  if (history.state !== 'preview') {
    history.scrollRestoration = 'manual';      // closing must not move the list
    history.pushState('preview', '');
  }
}
/* A press beside the preview or the Theatre menu only closes it. What lies under the finger does not react. */
let beside = null;
addEventListener('pointerdown', (e) => {
  const r = $('preview').getBoundingClientRect(), out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  beside = $('preview').open ? (e.target === $('preview') && out ? $('preview') : null)
    : $('booth').matches(':popover-open') && !e.target.closest?.('#booth, #corner, .leave, #notice') ? $('booth') : null;
}, true);
addEventListener('click', (e) => {
  if (!beside || !e.detail) return;      // no detail: a key pressed the button
  e.preventDefault(); e.stopImmediatePropagation();
  if (beside === $('preview')) beside.close(); else if (beside.matches(':popover-open')) beside.hidePopover();
  beside = null;
}, true);
/* A phone's Back closes the preview and stays on the page. While it is open there is one more step in the history to
   go back from, and closing it any other way takes that step out again. */
let goingBack = false;
function dropStep() {
  if (history.state !== 'preview') return;
  goingBack = true; setTimeout(() => { goingBack = false; }, 1000);
  history.back();
}
addEventListener('popstate', () => {
  const ours = goingBack;
  goingBack = false;
  // The step of a preview that is closed already has nothing to show, so Back goes on to the one before.
  if (history.state === 'preview') { if (!$('preview').open) history.back(); return; }
  history.scrollRestoration = 'auto';
  if (!$('preview').open) return;
  if (ours) history.pushState('preview', '');      // the next preview was opened before the step was gone
  else $('preview').close();
});
function neighbour(by) {
  const rooms = shown.list(), i = rooms.findIndex((r) => r.name === shown.room.name);
  return i < 0 ? undefined : rooms[i + by];
}
function step(by) {
  const next = neighbour(by);
  if (!next) return;
  shown.room = next; shown.stepped = true;
  drawPreview();
}
function syncArrows() {
  if (!$('preview').firstChild) return;
  for (const [key, by] of [['before', -1], ['after', 1]]) $('preview').querySelector(`[data-key=${key}]`).setAttribute('aria-disabled', String(!neighbour(by)));
}
function drawPreview() {
  const box = $('preview'), { room } = shown, screen = h('div', { class: 'screen' });
  document.body.append($('notice'));   // a message may sit inside the preview, which is about to be emptied
  // While you step quickly only the picture shows. The video starts when you stay on a room.
  clearTimeout(starting);
  if (shown.stepped) { screen.append(picture(room)); starting = setTimeout(() => screen.replaceChildren(player(room.name, true)), 300); }
  else screen.append(player(room.name, true));
  // The Close button takes the focus. Inside the video, Escape and the arrow keys would never reach this page.
  rebuild(box,
    h('div', { class: 'show' }, screen,
      iconButton('left', 'Previous room (left arrow key)', () => step(-1), { key: 'before', class: 'ib before' }),
      iconButton('right', 'Next room (right arrow key)', () => step(1), { key: 'after', class: 'ib after' })),
    h('div', { class: 'preview-body' },
      h('div', { class: 'split' }, h('h2', { id: 'preview-name', 'aria-live': 'polite' }, room.name), h('span', { class: 'gap' }), faveButton(room), iconButton('x', 'Close preview', () => box.close(), { autofocus: true, key: 'close' })),
      h('p', { class: 'soft' }, [watching(room.viewers ?? (states.get(room.name) || faveStates.get(room.name))?.viewers), liveFor(room.started), room.location].filter(Boolean).join(', ')),
      room.subject && h('p', { class: 'subject' }, room.subject),
      h('p', { class: 'soft' }, 'No sound? Press the speaker at the bottom left of the video.'), addButton(room)));
  box.querySelectorAll('[data-add]').forEach(syncAdd);
  syncArrows();
  // Read the next rooms before the last one is reached.
  if (!neighbour(3) && [inFeed, notOnWall].includes(shown.list) && canLoadMore()) loadRooms(true);
  if (box.open && !box.contains(document.activeElement)) focusClose();
}
const focusClose = () => $('preview').querySelector('[data-key=close]')?.focus({ focusVisible: false });
/* A click on a video moves the keyboard focus into it, and then no key reaches this page. Bring it back, so the keys keep
   their meaning here. Not every browser reports that move, so this looks for it. On the normal wall the Tab key may go
   into the video that has sound. */
let inVideo = null, tabbed = false;
addEventListener('pointermove', () => { tabbed = false; }, { passive: true });
setInterval(() => {
  const el = document.activeElement, before = inVideo;
  inVideo = el?.tagName === 'IFRAME' ? el : null;
  if (!inVideo || inVideo !== before) return;     // a moment for the click itself
  if (!$('preview').open && !S.theatre && tabbed) return;
  inVideo.blur();      // without this, Firefox sometimes ignores the next line
  if ($('preview').open) focusClose(); else $('stage').focus({ preventScroll: true });
}, 300);
$('preview').addEventListener('close', () => {
  if ($('preview').open) return;      // the next one is open already, and this would empty it
  clearTimeout(starting);
  document.body.append($('notice'));
  $('preview').replaceChildren();
  dropStep();
  // After stepping, the list continues at the room seen last.
  if (shown?.stepped && shown.list === inFeed) feed.cards.get(shown.room.name)?.querySelector('.pic').focus();
  shown = null;
  const back = view === 'wall' ? heldSound.filter((n) => at(n) >= 0) : [];
  heldSound = [];
  if (back.length) { back.forEach((n) => sound.add(n)); drawSound(); }
});

/* ---------- the wall ---------- */
// The streams under the large one: five in a row where there is room, and more streams in as few rows as fit.
function smallCols(small, W) {
  const most = phone.matches ? 2 : W < 760 ? 3 : W < 1000 ? 4 : W < 1460 ? 5 : Math.floor((W + GAP) / (230 + GAP));
  return small <= 5 ? Math.min(5, most) : Math.max(Math.min(4, most), Math.ceil(small / Math.ceil(small / most)));
}
const STOPPED = { private: 'In a private show', group: 'In a group show', hidden: 'In a hidden show', away: 'Away from the camera', 'password protected': 'Now needs a password', missing: 'No room has this name' };
const notLive = (status) => (status === 'offline' ? 'Offline' : STOPPED[status] || 'Not showing video');

const muteButton = (cls) => {
  const any = sound.size > 0, label = any ? 'Mute all' : 'Unmute all';
  return button(label, any ? 'on' : 'off', cls, soundAll, { key: 'mute', 'aria-label': label, title: any ? 'Turn every sound off' : 'Turn the sound on for every stream' });
};
const fullButton = (id) => button('Full screen', 'full', '', () => (id ? $(id) : document.documentElement).requestFullscreen().catch(() => notice('This browser did not allow full screen.')), { key: 'full', 'aria-label': 'Full screen', title: 'Full screen' });
function drawTools() {
  $('tools').hidden = view !== 'wall';
  if (view !== 'wall') return;
  rebuild($('tools'), sizeSwitch(), theatreButton('Theatre mode'), muteButton(''),
    fullButton('wall-page'), clearButton(''),
    button('Add stream', 'plus', 'pick', () => pickFor(null), { key: 'add', 'aria-label': 'Add stream', title: 'Add stream' }));
}
// Hiding has to be quick, so on a phone its button is always under the thumb: second from the right on both pages.
const footHide = () => button('Hide everything', 'hide', 'bare eye', () => hide(true), { key: 'hide-foot', 'aria-label': 'Hide everything', title: 'Hide everything' });
function drawFoot() {
  rebuild($('foot'), view === 'wall'
    ? [muteButton('bare'), clearButton('bare'), button('Add', 'plus', 'pick', () => pickFor(null), { key: 'add', 'aria-label': 'Add stream', title: 'Add stream' }), footHide(), theatreButton('')]
    : [h('div', { class: 'foot-minis' }, S.wall.slice(0, 5).map((r) => h('div', { class: 'mini' }, picture(r)))), footHide(), h('a', { class: 'btn pick', href: '#wall' }, 'Open wall')]);
}
function takeOff(name) {
  const i = at(name);
  remove(name);
  const next = S.wall[Math.min(i, S.wall.length - 1)];
  if (next) tiles.get(next.name).el.querySelector('.take').focus(); else focusKey('add');
}
/* Hold a stream, or drag it with a mouse, to move it. The others make room as it passes over them. A stream with
   sound is held by its name strip, because its video belongs to Chaturbate's player. */
{
  const HOLD = 380, SLACK = 10;
  let start = null, drag = null, timer = 0, dropped = 0;
  const begin = () => { drag = { el: start.el, name: start.el.getAttribute('aria-label'), over: null }; drag.el.classList.add('moving'); $('stage').classList.add('sorting'); navigator.vibrate?.(15); };
  const end = () => {
    clearTimeout(timer); start = null;
    if (!drag) return;
    drag.el.classList.remove('moving'); $('stage').classList.remove('sorting'); drag = null; dropped = Date.now();
    changed();
  };
  $('stage').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.tile');
    if (!el || e.button || !e.isPrimary || S.wall.length < 2 || e.target.closest('button, a, input')) return;
    start = { el, x: e.clientX, y: e.clientY, id: e.pointerId };
    clearTimeout(timer);
    if (e.pointerType !== 'mouse') timer = setTimeout(() => { if (start && !drag) begin(); }, HOLD);
  });
  addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;     // another finger is not the one that holds
    if (e.pointerType === 'mouse' && !e.buttons) return end();     // the release happened outside the window
    if (!drag && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLACK) {
      if (e.pointerType === 'mouse') begin(); else { clearTimeout(timer); start = null; }     // a finger that moves before the hold ends is scrolling
    }
    if (!drag) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#stage .tile');
    if (!over || over === drag.el) { drag.over = null; return; }
    if (over === drag.over) return;
    drag.over = over;
    const from = at(drag.name), to = at(over.getAttribute('aria-label'));
    if (from < 0 || to < 0) return;
    const swapping = swapAt == null ? null : S.wall[swapAt]?.name;     // the stream a pick will replace keeps that role
    S.wall.splice(to, 0, ...S.wall.splice(from, 1));
    if (swapping) swapAt = at(swapping);
    drawWall();
  }, true);
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (!start || e.pointerId === start.id) end(); }, true);
  $('stage').addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });     // the page stays still while a stream is carried
  $('stage').addEventListener('contextmenu', (e) => { if (drag || start) e.preventDefault(); });               // a long press must not open the browser's menu
  $('stage').addEventListener('click', (e) => { if (Date.now() - dropped < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
}
/* Recorded streams on external archive sites. */
const recsLink = (name) => iconButton('recs', `Recs for ${name}`, () => showRecs(name), { class: 'ib recs', title: 'Recs' });
/* A tap on the video never changes sound. Only the speaker button does. */
function makeTile(room) {
  const { name } = room;
  const t = {
    screen: h('div', { class: 'screen' }), viewers: h('span', { class: 'soft watching' }),
    sound: iconButton('off', '', () => setSound(name, !sound.has(name))),
    lead: iconButton('lead', `Put ${name} in the spotlight`, () => { S.wallSize = 'spotlight'; trade(0, at(name)); }, { class: 'ib spot' }),
    swap: iconButton('swap', `Swap ${name} for another stream`, () => pickFor(at(name)), { class: 'ib trade', key: `swap-${name}` }),
    // The large stream's details stay shut until this is pressed, and the choice is kept.
    about: iconButton('info', 'Stream details', () => { S.details = !S.details; save(); drawWall(); }, { class: 'ib about' }),
    more: iconButton('info', `Details of ${name}`, () => showFacts(name), { class: 'ib more', key: `more-${name}` }),
  };
  t.el = h('article', { class: 'tile', 'aria-label': name }, t.screen, t.about, h('div', { class: 'strip' },
    h('strong', { title: name }, name), t.viewers, t.sound, t.more, recsLink(name), t.lead, t.swap, iconButton('x', `Take ${name} off the wall`, () => takeOff(name), { class: 'ib take' })));
  return t;
}
function drawTile(t, room, i) {
  const { name } = room, st = states.get(name), loud = sound.has(name);
  const stopped = st && st.status !== 'public';
  t.el.style.order = i ? i + 1 : 0;
  t.el.classList.toggle('lead', spotlit() && i === 0);
  t.el.classList.toggle('loud', loud && !stopped);
  const viewers = stopped ? null : st?.viewers ?? room.viewers;
  t.viewers.replaceChildren(...(viewers == null ? [] : [num(viewers), h('span', { class: 'wide' }, ' watching')]));
  t.sound.replaceChildren(icon(loud ? 'on' : 'off'));
  t.sound.hidden = stopped;
  t.sound.setAttribute('aria-label', loud ? `Sound is on for ${name}. Turn it off` : `Play sound from ${name}`);
  t.sound.title = loud ? 'Turn sound off' : 'Play sound';
  t.sound.setAttribute('aria-pressed', String(loud));
  t.lead.hidden = spotlit() && i === 0;
  t.swap.hidden = stopped;      // the picture's place offers the swap then
  t.about.setAttribute('aria-pressed', String(!!S.details));
  t.about.title = S.details ? 'Hide the details' : 'Show the details';
  const mode = stopped ? `${st.status}|${st.since}` : `play|${loud}`;
  if (t.mode === mode) return;     // leave a playing video alone
  t.mode = mode;
  if (!stopped) return t.screen.replaceChildren(player(name, loud));
  const text = st.status === 'offline'
    ? (st.since ? `Went offline at ${st.since}` : 'Offline now')
    : `${STOPPED[st.status] || 'Not showing video'}${st.since ? ` since ${st.since}` : ''}`;
  t.screen.replaceChildren(h('div', { class: 'stopped' }, h('p', {}, text), button('Swap stream', 'swap', '', () => pickFor(at(name)))));
}
const info = h('aside', { class: 'info' });
const slot = h('button', { type: 'button', class: 'slot', onclick: () => pickFor(null) });
function drawInfo() {
  const r = S.wall[0], st = states.get(r.name);
  const viewers = st?.viewers ?? r.viewers;
  const facts = [viewers != null && ['Watching now', num(viewers)], r.followers != null && ['Followers', num(r.followers)], r.location != null && ['Location', /\p{L}/u.test(r.location) ? r.location : 'Not given']].filter(Boolean);
  const was = info.querySelector('.taglist'), kept = was && info.dataset.room === r.name && [was.scrollLeft, was.scrollTop];   // a redraw keeps the place in the tags
  info.dataset.room = r.name;
  info.setAttribute('aria-label', `About ${r.name}`);
  rebuild(info, h('div', {}, h('div', { class: 'split' }, h('h2', {}, r.name), faveButton(r)), h('p', { class: 'soft' }, st && st.status !== 'public' ? 'Not live' : liveFor(r.started))),
    h('p', { class: 'subject' }, st?.subject || r.subject), r.tags.length > 0 && h('ul', { class: 'taglist' }, r.tags.map((t) => h('li', {}, `#${t}`))),
    h('dl', {}, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('div', { class: 'info-actions' }, button('Swap for another stream', 'swap', '', () => pickFor(0), { key: 'swap' }),
      h('a', { class: 'btn line', key: 'page', href: `${SITE}/${encodeURIComponent(r.name)}/`, target: '_blank', rel: 'noreferrer' }, 'Open the room page')));
  if (kept) info.querySelector('.taglist')?.scrollTo(...kept);
}
/* Small streams on a touch screen show buttons only. Their information button opens this card with the name and the rest. */
const facts = h('dialog', { class: 'facts', 'aria-labelledby': 'facts-name', onclick: (e) => { if (e.target === facts) facts.close(); } });
document.body.append(facts);
function showFacts(name) {
  const room = S.wall[at(name)], t = tiles.get(name);
  if (!room || !t) return;
  const st = states.get(name), live = !st || st.status === 'public';
  const more = [];      // the buttons a very small stream has no room for
  if (!t.swap.hidden && !t.swap.offsetParent) more.push(button('Swap', 'swap', 'line', () => { facts.close(); pickFor(at(name)); }));
  if (!t.el.querySelector('.recs').offsetParent) {
    more.push(button('Recs', 'recs', 'line', () => { facts.close(); showRecs(name); }));
  }
  facts.replaceChildren(h('div', { class: 'facts-body' },
    h('div', { class: 'split' }, h('h2', { id: 'facts-name' }, name), h('span', { class: 'gap' }), faveButton(room), iconButton('x', 'Close details', () => facts.close(), { autofocus: true })),
    h('p', { class: 'soft' }, live ? [liveFor(room.started), watching(st?.viewers ?? room.viewers)].filter(Boolean).join(' · ') : 'Not live'),
    h('p', { class: 'subject' }, st?.subject || room.subject),
    room.tags.length > 0 && h('ul', { class: 'taglist' }, room.tags.map((tag) => h('li', {}, `#${tag}`))),
    more.length > 0 && h('div', { class: 'facts-more' }, more)));
  facts.showModal();
}
const recsDialog = h('dialog', { class: 'facts', 'aria-labelledby': 'recs-name', onclick: (e) => { if (e.target === recsDialog) recsDialog.close(); } });
document.body.append(recsDialog);
function showRecs(name) {
  const u = encodeURIComponent(name);
  recsDialog.replaceChildren(h('div', { class: 'facts-body' },
    h('div', { class: 'split' }, h('h2', { id: 'recs-name' }, icon('recs'), ' Recs'), h('span', { class: 'gap' }), iconButton('x', 'Close recs', () => recsDialog.close(), { autofocus: true })),
    h('div', { class: 'facts-more' },
      h('a', { class: 'btn line', href: `https://www.archivebate.com/profile/${u}/most-popular`, target: '_blank', rel: 'noreferrer' }, 'Archivebate'),
      h('a', { class: 'btn line', href: `https://www.showcamrips.com/model/en/${u}`, target: '_blank', rel: 'noreferrer' }, 'ShowCamRips'))));
  recsDialog.showModal();
}
addEventListener('hashchange', () => { facts.close(); recsDialog.close(); });
const adding = () => !$('drawer').hidden && swapAt == null;
function drawWall() {
  const stage = $('stage'), names = new Set(S.wall.map((r) => r.name));
  stage.dataset.size = wallSize();
  for (const [name, t] of tiles) if (view !== 'wall' || !names.has(name)) { t.el.remove(); tiles.delete(name); }
  if (view !== 'wall') return;
  S.wall.forEach((r, i) => {
    let t = tiles.get(r.name);
    if (!t) { t = makeTile(r); tiles.set(r.name, t); stage.append(t.el); }
    drawTile(t, r, i);
  });
  const showInfo = spotlit() && S.wall.length > 0 && !S.theatre;
  stage.classList.toggle('plain', showInfo && !S.details);     // the large stream has its row to itself
  if (showInfo && S.details) { drawInfo(); if (!info.isConnected) stage.append(info); } else info.remove();
  slot.replaceChildren(icon('plus', 24), h('span', {}, !S.wall.length ? 'It’s quiet in here. Invite someone in' : adding() ? 'Next stream goes here' : 'Add stream'));
  slot.classList.toggle('next', adding());
  if (!slot.isConnected) stage.append(slot);
  fit();
}
/* Size the videos so the whole wall fits the window where it can. The dashed place for one more stream shows
   only in a gap at the end of the last row, on an empty wall, or while a stream is being added. */
const offerPlace = (inRows, cols) => { slot.hidden = S.wall.length > 0 && !adding() && inRows % cols === 0; };
function fit() {
  if (view !== 'wall') return fitCards();
  const stage = $('stage'), css = (name, value) => stage.style.setProperty(name, value);
  stage.style.maxWidth = '';     // measure the free width, not the cap set last time
  const W = stage.clientWidth - (S.theatre ? 0 : SPARE);
  if (S.theatre || !spotlit() || !S.wall.length) return fitRows(W, css);
  snap(false);
  const H = innerHeight - stage.getBoundingClientRect().top - scrollY - 16;
  const under = S.wall.length - 1 + adding(), cols = smallCols(under, W);
  offerPlace(under, cols);
  const small = Math.floor((W - GAP * (cols - 1)) / cols);
  let lead = W;
  if (!phone.matches) {
    const rows = Math.ceil(under / cols);
    const tall = H - rows * (small * 9 / 16 + STRIP + GAP) - STRIP;
    lead = Math.floor(Math.min(W * (S.details ? 0.7 : 1), Math.max(W * 0.5, tall * 16 / 9)));     // with the details shut the large stream may take the whole row
  }
  css('--small', `${small}px`);
  css('--lead', `${lead}px`);
  css('--lead-h', `${Math.round(lead * 9 / 16) + STRIP}px`);   // the details never run taller than the large stream
  css('--info', `${W - lead - GAP - 1}px`);   // fills the rest of the large stream's row
}
/* Theatre mode never shows part of a picture. When there are more rows than the window holds, the rows are made
   to fill it exactly, and scrolling comes to rest on a row. One more row is squeezed in when that
   narrows the pictures by no more than 15 percent or shows more picture. Otherwise the rows are spread out. */
const snap = (on) => document.documentElement.classList.toggle('snap', on);
/* On touch screens the style sheet does that. With a mouse it would pull every small turn of the wheel back to where
   it began, so here the page glides on to the next whole row in the direction of the turn. */
let lastTop = 0, down = true;
function glide() {
  if (touch.matches || !document.documentElement.classList.contains('snap')) return;
  const box = $(view === 'wall' ? 'stage' : 'cards'), above = parseFloat(box.style.getPropertyValue('--band')) || 0;
  const rows = [...box.querySelectorAll('.card, .tile:not(.lead)')].map((el) => el.getBoundingClientRect().top + scrollY - above);
  const stops = [0, ...rows, document.documentElement.scrollHeight - innerHeight].sort((a, b) => a - b);
  const to = down ? stops.find((y) => y >= scrollY - 2) : stops.findLast((y) => y <= scrollY + 2);
  if (Math.abs(to - scrollY) > 2) scrollTo({ top: to, behavior: calm.matches ? 'auto' : 'smooth' });
}
function wholeRows(across) {
  const gap = THEATRE_GAP;
  // On a phone the window grows while the address bar is away. The number of rows stays the same through that.
  const fits = (Math.min(innerHeight, document.documentElement.clientHeight) + gap) / (across * 9 / 16 + gap);
  const full = Math.floor(fits), rows = fits < (full + 1) * 0.85 && fits * fits <= full * (full + 1) ? full : full + 1;
  const row = (innerHeight - gap * (rows - 1)) / rows, cell = Math.min(across, Math.floor(row * 16 / 9));
  return { row, cell, band: (row - cell * 9 / 16) / 2 };
}
function fitCards() {
  const box = $('cards'), style = (columns, row, band) => { box.style.gridTemplateColumns = columns; box.style.setProperty('--row', row); box.style.setProperty('--band', band); };
  style('', '', '');       // measure the columns the style sheet gives
  const cols = getComputedStyle(box).gridTemplateColumns.split(' ').length, across = (box.clientWidth - THEATRE_GAP * (cols - 1)) / cols;
  const long = S.theatre && Math.ceil(box.children.length / cols) * (across * 9 / 16 + THEATRE_GAP) - THEATRE_GAP > innerHeight;
  if (long) {
    const { row, cell, band } = wholeRows(across);
    style(`repeat(${cols}, ${cell}px)`, `${row}px`, `${band}px`);
  }
  snap(long);
}
/* Rows of equal cells. In Theatre mode's Spotlight the large stream covers several of them, chosen so that
   the number of streams on the wall fills the rows with as few holes as possible. */
const CELLS = [1, 1, 3, 3, 4, 5, 3, 4, 4, 5, 5];   // streams on the wall -> cells in a row, all but one under the large stream
function fitRows(W, css) {
  const n = S.theatre ? S.wall.length : Math.max(1, S.wall.length + adding()), big = S.theatre && spotlit(), few = n < CELLS.length;
  const fitted = wallSize() === 'fit';
  const gap = S.theatre ? THEATRE_GAP : GAP, strip = S.theatre ? 0 : STRIP;
  // The phone's bottom bar lies over the page, so its height is not free for streams.
  const H = innerHeight - (S.theatre ? 0 : $('stage').getBoundingClientRect().top + scrollY + 16 + $('foot').offsetHeight);
  // Every choice below uses the width without a scroll bar. Otherwise a bar that comes and goes would change the
  // choice, which would bring the bar back, without end.
  const free = W + innerWidth - document.documentElement.clientWidth;
  const height = (rows) => Math.floor(((H - gap * (rows - 1)) / rows - strip) * 16 / 9);   // the width at which this many rows are in the window
  const spanOf = (cols) => (!big ? 1 : phone.matches ? 2 : Math.max(1, cols - (few ? 1 : 2)));
  const rowsOf = (cols, span = spanOf(cols)) => (big ? span + Math.max(0, Math.ceil((n - 1 - span * (cols - span)) / cols)) : Math.ceil(n / cols));
  // A long Spotlight wall takes the number of columns that gives the largest small streams with all of them in view.
  const widest = () => [5, 6, 7, 8, 9, 10, 11, 12].map((cols) => [Math.min(height(rowsOf(cols)), (free - gap * (cols - 1)) / cols), cols]).reduce((a, b) => (b[0] >= a[0] ? b : a))[1];
  let cols = big ? (phone.matches ? 2 : few ? CELLS[n] : widest()) : S.theatre && n === 1 && wallSize() === 'large' ? 1
    : fitted ? widestRow(n, (c) => Math.min(height(Math.ceil(n / c)), (free - gap * (c - 1)) / c)) : (IN_A_ROW[wallSize()] || 3) - (free < 760 ? 1 : 0);
  // Small puts more in a row once the wall is too long for the window.
  if (!big && wallSize() === 'small') while (height(Math.ceil(n / cols)) < 240 && (free - gap * cols) / (cols + 1) >= 240) cols++;
  offerPlace(S.wall.length, cols);
  const span = spanOf(cols), rows = rowsOf(cols);
  const across = Math.floor((W - gap * (cols - 1)) / cols);
  const whole = height(rows);
  // Medium and Large shrink to show the whole wall, but always stay clearly larger than the next smaller size.
  // Fit stops shrinking at 100 pixels across; a window too short for that scrolls.
  const least = big ? 0 : fitted ? 100 : wallSize() === 'small' ? 240 : (free - gap * cols) / (cols + 1) * 1.15;
  let cell = across, row = 0, band = 0;
  if (whole < across && (fitted || !phone.matches) && whole >= least) cell = whole;
  else if (whole < across && S.theatre) {
    ({ row, cell, band } = wholeRows(across));
    // The end of the wall would cut the large stream, so show it all.
    if (big && rows * row - innerHeight < span * row) { cell = whole; row = band = 0; }
  }
  else if (whole < across && !phone.matches && least === 240) cell = Math.min(least, across);
  css('--row', row ? `${row}px` : '');
  css('--band', `${band}px`);
  const used = S.theatre ? Math.max(1, Math.min(cols, n)) : cols;
  css('--small', `${cell}px`);
  css('--cols', big ? cols : used);
  css('--span', span);
  $('stage').style.maxWidth = phone.matches && cell === across ? '' : `${cell * (big ? cols : used) + gap * ((big ? cols : used) - 1) + (S.theatre ? 0 : SPARE)}px`;
  snap(row > 0);
}
async function checkStates() {
  if (view === 'wall' && S.wall.length && !document.hidden) {
    for (const [name, now] of await askStates(S.wall)) {
      if (at(name) < 0) continue;   // taken off while the answer was on its way
      const was = states.get(name);
      now.since = was ? (was.status === now.status ? was.since : clock()) : '';
      states.set(name, now);
    }
    drawWall();
  }
}

/* ---------- add or swap beside the wall ---------- */
const drawer = {};
let openedFrom;
function pickFor(index) {
  if ($('drawer').hidden) endSearch();
  swapAt = index;
  openedFrom = document.activeElement?.dataset?.key;
  openDrawer(true);
}
function openDrawer(open) {
  const inside = $('drawer').contains(document.activeElement);
  $('drawer').hidden = !open;
  if (!open) {
    swapAt = null; filtersOpen = false; drawWall(); placeCorner(); $('drawer').replaceChildren();
    for (const k in drawer) delete drawer[k];
    if (inside) focusKey(openedFrom || 'add');
    return;
  }
  drawDrawer();
  drawWall();
  $('drawer').scrollIntoView({ block: 'nearest' });
  if (!touch.matches) $('drawer').querySelector('input')?.focus();     // on a touch screen the keyboard opens only when a field is tapped
}
function drawDrawer() {
  if ($('drawer').hidden) return;
  Object.assign(drawer, { row: h('div', { class: 'pair' }), filters: h('div', { class: 'drawer-filters' }), summary: h('p', { class: 'soft', role: 'status' }), list: h('ul'), more: h('div', { class: 'more' }) });
  const target = swapAt != null && S.wall[swapAt];
  $('drawer').replaceChildren(
    h('div', { class: 'split' }, h('h2', {}, target ? `Swap ${target.name}` : 'Add a stream'), iconButton('x', 'Close', () => openDrawer(false))),
    searchBox('Search streams'), drawer.row, drawer.filters, drawer.summary, drawer.list, drawer.more,
    h('p', { class: 'soft note' }, 'Streams already on the wall are left out of this list.'));
  drawFilters();
  if (feed.rooms.length || feed.loading) drawFeed(); else loadRooms();
}

/* ---------- hide everything: a dull sheet covers the page until the same key is pressed again ---------- */
let covered = false, sheet, leftAt;
const others = new BroadcastChannel(KEY);     // Roomwall in other tabs, which hides and returns together with this one
const hideButton = () => button('Hide everything', 'hide', '', () => hide(true), { key: 'hide', title: 'Hide everything (the key left of 1)' });
function hide(on) { cover(on); others.postMessage(on); }
others.onmessage = (e) => cover(e.data);
function cover(on) {
  if (on === covered) return;
  covered = on;
  if (!on) return uncover();
  leftAt = scrollY;
  if (!sheet) {
    sheet = makeSheet(() => hide(false));
    sheet.addEventListener('close', () => { if (covered) sheet.showModal(); });     // a browser may close it without asking
    document.body.append(sheet);
  }
  sheet.querySelector('footer p').textContent = S.toldSheet ? '' : `To go back, ${touch.matches ? 'tap' : 'press the key left of 1 again or'} the icon at the top left.`;
  window.disguise(NAME);
  sheet.showModal();
  // This page cannot turn the sound off inside a player, so every player goes.
  document.querySelectorAll('iframe').forEach((el) => el.remove());
}
function uncover() {
  if (!S.toldSheet) { S.toldSheet = true; save(); }
  window.disguise();
  sheet.close();
  tiles.forEach((t) => { t.mode = null; });
  drawWall();
  if ($('preview').open) drawPreview();
  scrollTo(0, leftAt);
}
/* The key left of 1, whatever a keyboard prints on it. It works while you type too. */
addEventListener('keydown', (e) => {
  const ours = e.code === 'Backquote' && !e.ctrlKey && !e.altKey && !e.metaKey;
  if (e.key === 'Tab') tabbed = true;
  if (!ours && !covered) return;
  e.stopImmediatePropagation();      // no other key reaches the page behind the sheet
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (ours || move || e.key === 'Escape') e.preventDefault();
  if (move) sheet.move(...move);
  if (ours && !e.repeat) hide(!covered);
}, true);

/* ---------- start ---------- */
function route() {
  const sent = takeSent(), before = view;
  view = location.hash === '#wall' ? 'wall' : 'browse';
  if (view === 'browse') { sound.clear(); if (!$('drawer').hidden) openDrawer(false); }
  if (view !== before) endSearch();
  document.body.dataset.view = view;
  $('browse-page').hidden = view !== 'browse';
  $('wall-page').hidden = view !== 'wall';
  document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  filtersOpen = false;
  if (!$('notice').querySelector('.btn')) $('notice').hidden = true;     // Undo stays when the page changes
  if ($('booth').matches(':popover-open')) $('booth').hidePopover();
  drawTheatre();
  if (view === 'browse') { $('search').replaceChildren(searchBox('Room name, topic or tag')); drawFilters(); if (feed.rooms.length || feed.loading) drawFeed(); else loadRooms(); }
  changed();
  scrollTo(0, 0);
  checkStates();
  if (view === 'browse') { drawFaves(); checkFaves(); }
  if (sent) notice(...sent);
}
addEventListener('hashchange', route);
/* Roomwall is open in another tab too: take over its wall and favourites, so that neither tab undoes the other's. */
addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  const { wall, faves } = load();
  if (JSON.stringify([wall, faves]) === JSON.stringify([S.wall, S.faves])) return;
  Object.assign(S, { wall, faves });
  for (const n of [...sound]) if (at(n) < 0) sound.delete(n);
  if (swapAt != null) openDrawer(false);
  document.querySelectorAll('[data-fave]').forEach(syncFave);
  draw(); drawFaves(); checkStates(); checkFaves();
});
addEventListener('resize', () => { fit(); placeCorner(); fillTheatre(); });
addEventListener('scroll', () => { down = scrollY >= lastTop; lastTop = scrollY; fillTheatre(); }, { passive: true });
document.addEventListener('scrollend', glide);
for (const type of ['pointermove', 'pointerover', 'pointerdown', 'keydown']) { addEventListener(type, wake, { passive: true }); addEventListener(type, stir, { passive: true }); }
stir();
document.addEventListener('fullscreenchange', fit);
/* A tab that is not in front plays nothing. This page cannot pause a player, so every player goes, and the
   streams start again when the tab is back. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return document.querySelectorAll('iframe').forEach((el) => el.remove());
  tiles.forEach((t) => { t.mode = null; });
  drawWall();
  if ($('preview').open && !covered) drawPreview();
  checkStates(); checkFaves(); refreshPictures();
});
document.addEventListener('keydown', (e) => {
  if (document.fullscreenElement?.tagName === 'IFRAME') return;     // one video fills the screen, and only the hide key works there
  const clearing = e.target.type === 'search' && e.target.value;   // the first Escape empties the search box
  if (e.key === 'Escape' && !facts.open && !$('preview').open && !$('booth').matches(':popover-open')) {
    if (!$('drawer').hidden) { if (!clearing) openDrawer(false); } else if (S.theatre) setTheatre(false);
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && $('preview').open && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
});
new ResizeObserver(fit).observe($('stage'));
$('corner').append(icon('sliders', 24));
$('hide').append(icon('hide'));
$('hide').addEventListener('click', () => hide(true));
$('leave').addEventListener('click', () => setTheatre(false));
$('veil').append(icon('hide', 24));
$('veil').addEventListener('click', () => hide(true));
phone.addEventListener('change', () => { drawTheatre(); changed(); });
setInterval(() => { checkStates(); checkFaves(); }, 60000);
setInterval(refreshPictures, 15000);
if (document.documentElement.classList.contains('covered')) cover(true);     // refreshed behind the sheet
route();
