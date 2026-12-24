const SITE = 'https://chaturbate.com', SILENT_SITE = 'https://de.chaturbate.com';
// The server says which categories it lists (its CATEGORIES setting).
const CATEGORIES = [['f', 'Female'], ['m', 'Male'], ['c', 'Couple'], ['t', 'Trans']]
  .filter(([v]) => document.documentElement.dataset.categories.split(',').includes(v));
const REGIONS = [['', 'Any region'], ['NA', 'North American'], ['SA', 'South American'], ['ER', 'Euro Russian'], ['AS', 'Asian'], ['O', 'Other region']];
const LEAST = [[0, 'Any number'], [100, '100 or more'], [1000, '1,000 or more']];
const SORTS = [['watched', 'Most watched'], ['started', 'Newest online'], ['name', 'Room name']];
const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
// The wall's sizes and how many streams each puts in a row. Spotlight is one large stream with the others small.
const WALL_SIZES = [['spotlight', 'Spotlight'], ...SIZES], IN_A_ROW = { small: 4, medium: 3, large: 2 };
const NO_FILTERS = { genders: [], region: '', least: 0, tag: '', fresh: false };
const DEFAULTS = { q: '', ...NO_FILTERS, sort: 'watched', wall: [], wallSize: 'spotlight', places: 6, faves: [], theatre: false, size: 'medium' };
const FAVES_MAX = 45;   // five status requests a minute at most
const GAP = 10, THEATRE_GAP = 2, STRIP = 44, KEY = 'roomwall';

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 700px)'), touch = matchMedia('(hover: none)');
const S = load();
let sound = null;          // name of the one room with sound on
let swapAt = null;         // wall position the next pick replaces
let view = 'browse';
let filtersOpen = false;
const emptyFeed = () => ({ rooms: [], order: [], cards: new Map(), grew: true, next: 0, total: null, locked: 0, matched: true, loading: false, error: '' });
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
  rows: '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M2 12h20M8.7 5v14M15.3 5v14"/>',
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
  (($('preview').open && $('preview')) || document.fullscreenElement || document.body).append(box);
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
/* Chaturbate's player saves one sound setting per web address and applies it to every stream it opens there.
   So the one stream with sound uses the main address, and the silent ones use the German address, which
   shows the same video and cannot change that setting. Without the autoplay permission they cannot start loud. */
function player(name, loud) {
  const q = new URLSearchParams({ bgcolor: 'black', embed_video_only: 1, disable_overlay: 1, mobileRedirect: 'never' });
  if (!loud) q.set('disable_sound', 1);
  return h('iframe', {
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
  if (document.hidden || $('preview').open) return;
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
const isFull = () => swapAt == null && S.wall.length >= S.places;

function add(room) {
  if (swapAt != null) {
    const old = S.wall[swapAt];
    if (old && old.name === sound) sound = null;
    if (old) states.delete(old.name);
    S.wall[swapAt] = room;
    swapAt = null;
    openDrawer(false);
  } else if (isFull()) {
    notice(`All ${S.places} places on the wall are filled. Take a stream off or choose more places.`);
    return;
  } else S.wall.push(room);
  changed();
}
function remove(name) {
  const i = at(name);
  if (i < 0) return;
  S.wall.splice(i, 1);
  if (sound === name) sound = null;
  if (swapAt != null) { swapAt = null; if (view === 'wall') drawDrawer(); }
  states.delete(name);
  changed();
}
function clearWall(e) {
  const before = { wall: S.wall, places: S.places, sound, states: new Map(states) };
  S.wall = []; sound = null; swapAt = null; states.clear();
  if (!$('drawer').hidden) drawDrawer();
  if ($('booth').matches(':popover-open')) $('booth').hidePopover();     // it can lie over the Undo button
  changed();
  notice(`${before.wall.length === 1 ? '1 stream' : `${before.wall.length} streams`} taken off the wall.`, 15000, button('Undo', null, 'small', () => {
    // Streams added since then stay, as far as the places allow.
    const all = [...before.wall, ...S.wall.filter((r) => !before.wall.some((o) => o.name === r.name))];
    S.places = Math.max(S.places, before.places);
    S.wall = all.slice(0, S.places);
    swapAt = null;
    for (const [name, st] of before.states) if (!states.has(name)) states.set(name, st);
    if (view === 'wall' && !sound && at(before.sound) >= 0) sound = before.sound;
    $('notice').hidden = true;
    if (!$('drawer').hidden) drawDrawer();
    changed();
    checkStates();
    focusKey('clear-wall');
    if (all.length > S.places) notice(`Your streams are back. ${all.length - S.places} you added since then did not fit.`);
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
function setPlaces(n) {
  if (S.wall.length > n) {
    notice(`${S.wall.length} streams are on the wall, so ${n} places is too few. Take ${S.wall.length - n} off first.`);
  } else S.places = n;
  changed();
}
function setSound(name) {
  sound = name;
  drawTools(); drawWall();
  if (!name || S.tipped) return;
  S.tipped = true; save();
  notice(`If ${name} stays silent, press the speaker at the bottom left of its video once. Chaturbate remembers that for the next streams.`, 14000);
}
function changed() {
  save();
  $('count').textContent = S.wall.length;
  document.querySelectorAll('[data-add]').forEach(syncAdd);
  drawPanel(); drawTools(); drawFoot(); drawWall(); drawBooth();
}

const spotlit = () => S.wallSize === 'spotlight';
const wallSize = () => (phone.matches && S.wallSize === 'small' ? 'medium' : S.wallSize);   // a phone is too narrow for Small
const sizeSwitch = () => segments('Video size', WALL_SIZES.filter(([v]) => !phone.matches || v !== 'small'), wallSize(), (v) => { S.wallSize = v; changed(); });
const placesSelect = () => select('Places on the wall', [4, 6, 9].map((n) => [n, `${n} places`]), S.places, (v) => setPlaces(Number(v)), { key: 'places' });

function drawPanel() {
  const minis = Array.from({ length: S.places }, (_, i) => (S.wall[i] ? h('div', { class: 'mini' }, picture(S.wall[i])) : h('div', { class: 'mini hole' })));
  const map = spotlit()
    ? h('div', { class: 'map', 'aria-hidden': 'true' }, h('div', { class: 'map-top' }, minis[0], h('div', { class: 'lines' }, h('i'), h('i'), h('i'), h('i'))), h('div', { class: 'map-row', style: `--n:${smallCols(S.places)}` }, minis.slice(1)))
    : h('div', { class: 'map', 'aria-hidden': 'true' }, h('div', { class: 'map-row', style: `--n:${IN_A_ROW[S.wallSize]}` }, minis));
  rebuild($('picked'),
    h('div', { class: 'split' }, h('h2', {}, 'Your wall'), clearButton('line small')), h('p', { class: 'soft' }, `${S.wall.length} of ${S.places} places filled`),
    sizeSwitch(), placesSelect(), map,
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
  const waiting = liveFaves().filter((r) => at(r.name) < 0), free = Math.max(0, S.places - S.wall.length);
  if (!waiting.length) return notice(liveFaves().length ? 'Every live favourite is already on the wall.' : 'None of your favourites is live right now.');
  if (!free) return notice(`All ${S.places} places on the wall are filled. Take a stream off or choose more places.`);
  S.wall.push(...waiting.slice(0, free));
  changed();
  if (waiting.length > free) notice(`${waiting.length - free} more live favourites did not fit. Choose more places to add them.`);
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
        h('span', { class: 'soft' }, !st ? 'Checking…' : on ? `${num(st.viewers)} watching` : st.status === 'offline' ? 'Offline' : STOPPED[st.status] || 'Not showing video'),
        on && addButton(r));
    })));
  $('faves').querySelectorAll('[data-add]').forEach(syncAdd);
}
async function checkFaves() {
  if (view !== 'browse' || document.hidden) return;
  for (let i = 0; i < S.faves.length; i += 9) {
    try {
      const got = await api(`/api/status?names=${S.faves.slice(i, i + 9).map((r) => r.name).join(',')}`);
      for (const [name, now] of Object.entries(got)) if (isFave(name)) faveStates.set(name, now);
    } catch { /* keep the last known state; the next check is a minute away */ }
  }
  drawFaves();
}

/* ---------- filters and the room list ---------- */
const activeFilters = () => [
  ...S.genders.map((g) => [CATEGORIES.find(([v]) => v === g)?.[1], () => { S.genders = S.genders.filter((x) => x !== g); }]),
  S.region && [REGIONS.find(([v]) => v === S.region)?.[1], () => { S.region = ''; }],
  S.least > 0 && [`${num(S.least)} or more watching`, () => { S.least = 0; }],
  S.tag && [`#${S.tag}`, () => { S.tag = ''; }],
  S.fresh && ['New rooms only', () => { S.fresh = false; }],
].filter(Boolean);
function filtersChanged(redrawForm = true) { save(); drawFilters(redrawForm); loadRooms(); }
function clearFilters() { Object.assign(S, structuredClone(NO_FILTERS)); filtersChanged(); }

const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
function tick(label, key, on, onchange) {
  return h('label', { class: 'tick' }, h('input', { type: 'checkbox', key, checked: on, onchange: (e) => onchange(e.target.checked) }), label);
}
function filterForm() {
  const tag = h('input', { type: 'text', key: 'tag', placeholder: 'Type a tag', value: S.tag, maxlength: 40, autocapitalize: 'none', oninput: () => {
    S.tag = tag.value.trim().replace(/^#/, '').replace(/[^\p{L}\p{N}_-]/gu, '').toLowerCase();
    // The form stays in place while someone types in it, so no click or focus is lost.
    clearTimeout(tagTyping); tagTyping = setTimeout(() => filtersChanged(false), 600); } });
  return [
    h('div', { class: 'split' }, h('h2', {}, 'Filters'), button('Clear all', null, 'line small', clearFilters, { key: 'clear' })),
    CATEGORIES.length > 1 && h('fieldset', {}, h('legend', {}, 'Category'), CATEGORIES.map(([v, t]) => tick(t, `g-${v}`, S.genders.includes(v), (on) => {
      S.genders = on ? [...S.genders, v] : S.genders.filter((x) => x !== v); filtersChanged(); }))),
    field('Region', select('Region', REGIONS, S.region, (v) => { S.region = v; filtersChanged(); }, { key: 'region' })),
    field('Watching now', select('Watching now', LEAST, S.least, (v) => { S.least = Number(v); filtersChanged(); }, { key: 'least' })),
    field('Tag', tag),
    tick('New rooms only', 'fresh', S.fresh, (on) => { S.fresh = on; filtersChanged(); }),
  ];
}
let typing, tagTyping;
function searchBox(label) {
  const input = h('input', { type: 'search', key: 'q', 'aria-label': 'Search streams', placeholder: label, value: S.q, maxlength: 80, autocapitalize: 'none', oninput: () => {
    S.q = input.value; clearTimeout(typing); typing = setTimeout(() => { save(); loadRooms(); }, 450); } });
  return h('div', { class: 'searchbox' }, icon('search'), input);
}
const sortSelect = () => select('Sort streams', SORTS, S.sort, (v) => { S.sort = v; feed.order = []; save(); drawFilters(); drawFeed(); }, { key: 'sort' });
const filterToggle = () => button(activeFilters().length ? `Filters: ${activeFilters().length} on` : 'Filters', 'sliders', 'line', () => { filtersOpen = !filtersOpen; drawFilters(); }, { key: 'toggle', 'aria-expanded': String(filtersOpen) });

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
async function loadRooms(more = false) {
  request?.abort();
  const mine = request = new AbortController();
  if (!more) feed = emptyFeed();
  Object.assign(feed, { loading: true, error: '' });
  drawFeed();
  try {
    const seen = new Set(feed.rooms.map((r) => r.name));
    const start = seen.size;
    // A viewer limit can empty most of a page, so read up to three pages for one press.
    for (let page = 0; page < 3 && feed.next != null && feed.rooms.length < start + 12; page++) {
      const p = new URLSearchParams({ q: query(), genders: S.genders.join(','), region: S.region, tag: S.tag, new: S.fresh, least: S.least, offset: feed.next });
      const d = await api(`/api/rooms?${p}`, mine.signal);
      for (const r of d.rooms) if (!seen.has(r.name)) { seen.add(r.name); feed.rooms.push(r); }
      if (p.get('offset') === '0') feed.matched = d.matched;
      feed.next = d.next; feed.total = d.total; feed.locked += d.locked;
    }
    feed.grew = feed.rooms.length > start;
  } catch (e) {
    if (mine.signal.aborted) return;
    feed.error = e instanceof TypeError ? 'The Roomwall server did not answer. Check the connection and try again.' : e.message;
  }
  feed.loading = false;
  drawFeed();
  fillTheatre();
}
const ORDER = { watched: (a, b) => b.viewers - a.viewers, started: (a, b) => (b.started || 0) - (a.started || 0), name: (a, b) => a.name.localeCompare(b.name) };

function syncAdd(b) {
  const on = at(b.dataset.add) >= 0, full = !on && isFull(), short = 'short' in b.dataset;
  b.className = `btn ${on ? 'on' : ''} ${full ? 'dim' : ''}`;
  b.setAttribute('aria-disabled', String(full));
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? `Take ${b.dataset.add} off the wall` : full ? `Wall full, cannot add ${b.dataset.add}` : `Add ${b.dataset.add} to the wall`);
  const face = `${on}|${full}`;
  if (b.dataset.face !== face) b.replaceChildren(icon(on ? 'loved' : 'heart'), h('span', {}, on ? 'On wall' : full ? 'Wall full' : short ? 'Add' : 'Add to wall'));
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
function card(room) {
  return h('article', { class: 'card' },
    h('button', { type: 'button', class: 'pic', 'aria-label': `Preview ${room.name}`, onclick: () => preview(room) }, picture(room), room.isNew && h('span', { class: 'flag' }, 'New')), faveButton(room),
    h('div', { class: 'card-body' },
      h('div', { class: 'split' }, h('h3', { title: room.name }, room.name), h('span', { class: 'soft nowrap' }, num(room.viewers), h('span', { class: 'wide' }, ' watching'))),
      h('p', { class: 'soft tags' }, room.tags.slice(0, 3).map((t) => `#${t}`).join(' ') || '\u00a0'),
      addButton(room)));
}
function found(room) {
  return h('li', { class: 'found' },
    h('button', { type: 'button', class: 'pic', 'aria-label': `Preview ${room.name}`, onclick: () => preview(room, notOnWall) }, picture(room)),
    h('div', { class: 'who' }, h('strong', { title: room.name }, room.name), h('span', { class: 'soft' }, `${num(room.viewers)} watching`)), addButton(room, true));
}
function drawFeed() {
  const order = ORDER[S.sort] || ORDER.watched;
  // Theatre mode loads more while you scroll, and the preview while you step. New rooms then go to the end, so
  // nothing you look at moves and the next room is always a new one.
  const place = new Map(inBrowseTheatre() || shown ? feed.order.map((r, i) => [r.name, i]) : []);
  const spot = (r) => place.get(r.name) ?? place.size;
  const rooms = [...feed.rooms].sort((a, b) => spot(a) - spot(b) || order(a, b));
  feed.order = rooms;
  const count = feed.rooms.length;
  const summary = feed.error ? feed.error
    : feed.loading && !count ? 'Seeing who’s on…'
      : !count ? 'No live stream matches. Remove a filter or change the search.'
        : [!feed.matched && `No live stream matches “${query()}”. Chaturbate suggests these instead.`,
          feed.total == null ? `${num(count)} streams shown.` : `${num(count)} of ${num(Math.max(feed.total, count))} live streams shown.`,
          S.sort !== 'watched' && feed.next != null && 'Sorting covers the streams shown so far.',
          feed.locked > 0 && `${feed.locked} left out because they need a password.`].filter(Boolean).join(' ');
  const more = feed.error ? button('Try again', null, 'line', () => loadRooms(count > 0), { key: 'more' })
    : feed.next != null && count > 0 && button(feed.loading ? 'Loading…' : 'Show more', null, 'line', () => { if (!feed.loading) loadRooms(true); }, { key: 'more' });
  if (view === 'browse') {
    $('summary').textContent = summary;
    $('summary').classList.toggle('bad', !!feed.error);
    for (const r of rooms) if (!feed.cards.has(r.name)) feed.cards.set(r.name, card(r));
    const box = $('cards'), cards = rooms.map((r) => feed.cards.get(r.name));
    if ([...box.children].every((c, i) => c === cards[i])) box.append(...cards.slice(box.children.length));   // keeps the focus
    else box.replaceChildren(...cards);
    rebuild($('more'), more);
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
  if (!on && view === 'browse') $('search').replaceChildren(searchBox('Room name, topic or tag'));
  drawTheatre();
  if (view === 'browse') drawFeed(); else drawWall();
  scrollTo(0, 0);
  if (on) $('corner').focus();
  else [...document.querySelectorAll('[data-key=theatre]')].find((b) => b.offsetParent)?.focus();
  if (on && !S.toldTheatre) {
    S.toldTheatre = true; save();
    const what = view === 'wall' ? 'video' : 'picture';
    notice(`${!touch.matches ? `Point at a ${what} for its name and buttons.` : view === 'wall' ? 'Tap a video for its name and buttons.' : 'Tap a picture to open it.'} The round button at the bottom right holds the settings and the way out.`, 9000);
  }
}
function drawTheatre() {
  document.body.classList.toggle('theatre', S.theatre);
  document.body.dataset.size = S.size;
  drawBooth(); wake(); fillTheatre();
}
function drawBooth() {
  if (!S.theatre) return;
  const sized = (control) => h('div', { class: 'field' }, h('span', { 'aria-hidden': 'true' }, control.getAttribute('aria-label')), control);
  rebuild($('booth'), h('h2', {}, 'Theatre mode'), ...(view === 'wall' ? [
    h('a', { class: 'btn pick', href: '#browse', 'data-key': 'browse' }, 'Browse rooms'),
    sized(sizeSwitch()), field('Places', placesSelect()),
    button('Add stream', 'plus', '', () => { $('booth').hidePopover(); pickFor(null); }, { key: 'add' }),
    muteButton(''), fullButton(), clearButton(''),
  ] : [
    S.wall.length > 0 && h('a', { class: 'btn pick', href: '#wall', 'data-key': 'wall' }, `Open wall (${S.wall.length} of ${S.places})`),
    searchBox('Room name, topic or tag'),
    sized(segments('Picture size', SIZES, S.size, (v) => { S.size = v; save(); drawTheatre(); })),
    field('Sort by', sortSelect()), filterForm(),
  ]));
}
/* The corner button, and the names on the wall, show for a moment after the mouse, a finger or a key moves. */
let resting, blind = false;
function wake(e) {
  if (!S.theatre || (e?.type === 'pointerover' && e.pointerType !== 'mouse')) return;
  if (e?.type === 'pointerdown') blind = touch.matches && !document.body.classList.contains('awake'); else if (e?.type === 'keydown') blind = false;
  // After Escape closes the menu the button has the keyboard focus, which would keep it on the picture.
  if (e?.type === 'pointermove' && document.activeElement === $('corner') && !$('booth').matches(':popover-open')) $('corner').blur();
  document.body.classList.add('awake');
  clearTimeout(resting);
  resting = setTimeout(() => document.body.classList.remove('awake'), 2500);
}
/* On a touch screen the first tap only brings up the names and buttons. It never presses one that was still hidden. */
addEventListener('click', (e) => {
  if (!blind || !S.theatre) return;
  if (e.target.closest(view === 'browse' ? '#corner, #leave' : '.strip, #leave') || e.target.classList.contains('screen')) { e.preventDefault(); e.stopPropagation(); }
}, true);
/* Reads the next rooms while the end of the list is less than one window away. */
const canLoadMore = () => !feed.loading && !feed.error && feed.grew && feed.next != null && feed.rooms.length > 0;
function fillTheatre() {
  if (inBrowseTheatre() && canLoadMore() && $('more').getBoundingClientRect().top < innerHeight * 2) loadRooms(true);
}

/* ---------- the preview ---------- */
let heldSound = null;      // the wall stream that waits in silence while a preview is open
let shown = null;          // the open preview: its room, and the list its arrows step through
let starting;
const inFeed = () => feed.order;
const notOnWall = () => feed.order.filter((r) => at(r.name) < 0 || r.name === shown.room.name);

function preview(room, list = inFeed) {
  heldSound = sound;
  if (sound) setSound(null);
  shown = { room, list, stepped: false };
  drawPreview();
  $('preview').showModal();
}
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
      h('p', { class: 'soft' }, [`${num(room.viewers)} watching`, liveFor(room.started), room.location].filter(Boolean).join(', ')),
      room.subject && h('p', { class: 'subject' }, room.subject),
      h('p', { class: 'soft' }, 'No sound? Press the speaker at the bottom left of the video.'), addButton(room)));
  box.querySelectorAll('[data-add]').forEach(syncAdd);
  syncArrows();
  // Read the next rooms before the last one is reached.
  if (!neighbour(3) && [inFeed, notOnWall].includes(shown.list) && canLoadMore()) loadRooms(true);
  if (box.open && !box.contains(document.activeElement)) focusClose();
}
const focusClose = () => $('preview').querySelector('[data-key=close]')?.focus({ focusVisible: false });
/* A click on the video moves the keyboard focus into it. Bring it back, so the keys keep their meaning here. */
addEventListener('blur', () => setTimeout(() => {
  if (document.activeElement?.tagName !== 'IFRAME' || document.fullscreenElement?.tagName === 'IFRAME') return;
  if ($('preview').open) focusClose(); else if (S.theatre) $('stage').focus({ preventScroll: true });
}, 400));
$('preview').addEventListener('close', () => {
  clearTimeout(starting);
  document.body.append($('notice'));
  $('preview').replaceChildren();
  // After stepping, the list continues at the room seen last.
  if (shown?.stepped && shown.list === inFeed) feed.cards.get(shown.room.name)?.querySelector('.pic').focus();
  shown = null;
  if (heldSound && view === 'wall' && at(heldSound) >= 0) setSound(heldSound);
  heldSound = null;
});

/* ---------- the wall ---------- */
const smallCols = (places) => ({ 4: 3, 6: 5, 9: 4 })[places];
const STOPPED = { private: 'In a private show', group: 'In a group show', hidden: 'In a hidden show', away: 'Away from the camera', 'password protected': 'Now needs a password', missing: 'No room has this name' };

const muteButton = (cls) => button('Mute all', 'off', cls, () => setSound(null), { key: 'mute', 'aria-label': 'Mute all', title: 'Mute all' });
const fullButton = (id) => button('Full screen', 'full', '', () => (id ? $(id) : document.documentElement).requestFullscreen().catch(() => notice('This browser did not allow full screen.')), { key: 'full', 'aria-label': 'Full screen', title: 'Full screen' });
function drawTools() {
  $('tools').hidden = view !== 'wall';
  if (view !== 'wall') return;
  rebuild($('tools'), sizeSwitch(), placesSelect(), theatreButton('Theatre mode'), muteButton(''),
    fullButton('wall-page'), clearButton(''),
    button('Add stream', 'plus', 'pick', () => pickFor(null), { key: 'add', 'aria-label': 'Add stream', title: 'Add stream' }));
}
function drawFoot() {
  rebuild($('foot'), view === 'wall'
    ? [muteButton('bare'), clearButton('bare'), button('Add stream', 'plus', 'pick', () => pickFor(null), { key: 'add', 'aria-label': 'Add stream', title: 'Add stream' }), theatreButton('')]
    : [h('div', { class: 'foot-minis' }, S.wall.slice(0, 5).map((r) => h('div', { class: 'mini' }, picture(r)))), h('a', { class: 'btn pick', href: '#wall' }, 'Open wall')]);
}
function takeOff(name) {
  const i = at(name);
  remove(name);
  const next = S.wall[Math.min(i, S.wall.length - 1)];
  if (next) tiles.get(next.name).el.querySelector('.take').focus(); else focusKey('add');
}
function makeTile(room) {
  const { name } = room;
  const t = {
    screen: h('div', { class: 'screen', onclick: (e) => { if (e.target === t.screen) setSound(name); } }), viewers: h('span', { class: 'soft watching' }),
    sound: iconButton('off', '', () => setSound(sound === name ? null : name)),
    lead: iconButton('lead', `Put ${name} in the spotlight`, () => { S.wallSize = 'spotlight'; trade(0, at(name)); }, { class: 'ib spot' }),
  };
  t.el = h('article', { class: 'tile', 'aria-label': name }, t.screen, h('div', { class: 'strip' },
    h('strong', { title: name }, name), t.viewers, t.sound, t.lead, iconButton('x', `Take ${name} off the wall`, () => takeOff(name), { class: 'ib take' })));
  return t;
}
function drawTile(t, room, i) {
  const { name } = room, st = states.get(name), loud = sound === name;
  const stopped = st && st.status !== 'public';
  t.el.style.order = i ? i + 1 : 0;
  t.el.classList.toggle('lead', spotlit() && i === 0);
  t.el.classList.toggle('loud', loud && !stopped);
  t.viewers.textContent = stopped ? '' : `${num(st?.viewers ?? room.viewers)} watching`;
  t.sound.replaceChildren(icon(loud ? 'on' : 'off'));
  t.sound.hidden = stopped;
  t.sound.setAttribute('aria-label', loud ? `Sound is on for ${name}. Turn it off` : `Play sound from ${name}`);
  t.sound.title = loud ? 'Turn sound off' : 'Play sound';
  t.sound.setAttribute('aria-pressed', String(loud));
  t.lead.hidden = spotlit() && i === 0;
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
  const facts = [['Watching now', num(st?.viewers ?? r.viewers)], ['Followers', num(r.followers)], ['Location', /\p{L}/u.test(r.location) ? r.location : 'Not given']];
  info.setAttribute('aria-label', `About ${r.name}`);
  rebuild(info, h('div', {}, h('div', { class: 'split' }, h('h2', {}, r.name), faveButton(r)), h('p', { class: 'soft' }, st && st.status !== 'public' ? 'Not live' : liveFor(r.started))),
    h('p', { class: 'subject' }, st?.subject || r.subject), r.tags.length > 0 && h('ul', { class: 'taglist' }, r.tags.map((t) => h('li', {}, `#${t}`))),
    h('dl', {}, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('div', { class: 'info-actions' }, button('Swap for another stream', 'swap', '', () => pickFor(0), { key: 'swap' }),
      h('a', { class: 'btn line', key: 'page', href: `${SITE}/${encodeURIComponent(r.name)}/`, target: '_blank', rel: 'noreferrer' }, 'Open the room page')));
}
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
  if (showInfo) { drawInfo(); if (!info.isConnected) stage.append(info); } else info.remove();
  if (S.wall.length < S.places) {
    slot.replaceChildren(icon('plus', 24), h('span', {}, !S.wall.length ? 'It’s quiet in here. Invite someone in' : !$('drawer').hidden && swapAt == null ? 'Next stream goes here' : 'Add stream'));
    slot.classList.toggle('next', !$('drawer').hidden && swapAt == null);
    if (!slot.isConnected) stage.append(slot);
  } else slot.remove();
  fit();
}
/* Size the videos so the whole wall fits the window where it can. */
function fit() {
  if (view !== 'wall') return;
  const stage = $('stage'), css = (name, value) => stage.style.setProperty(name, value);
  stage.style.maxWidth = '';     // measure the free width, not the cap set last time
  const W = stage.clientWidth;
  if (S.theatre || !spotlit() || !S.wall.length) return fitRows(W, css);
  const H = innerHeight - stage.getBoundingClientRect().top - scrollY - 16;
  const cols = phone.matches ? 2 : Math.min(smallCols(S.places), W < 760 ? 3 : W < 1000 ? 4 : 5);
  const small = Math.floor((W - GAP * (cols - 1)) / cols);
  let lead = W;
  if (!phone.matches) {
    const rows = Math.ceil((S.places - 1) / cols);
    const tall = H - rows * (small * 9 / 16 + STRIP + GAP) - STRIP;
    lead = Math.floor(Math.min(W * 0.7, Math.max(W * 0.5, tall * 16 / 9)));
  }
  css('--small', `${small}px`);
  css('--lead', `${lead}px`);
  css('--info', `${W - lead - GAP - 1}px`);   // fills the rest of the large stream's row
}
/* Rows of equal cells. In Theatre mode's Spotlight the large stream covers several of them, chosen so that
   the number of streams on the wall fills the rows with as few holes as possible. */
const CELLS = [1, 1, 3, 3, 4, 5, 3, 4, 4, 5];   // streams on the wall -> cells in a row
function fitRows(W, css) {
  const n = S.theatre ? S.wall.length : S.places, big = S.theatre && spotlit();
  const gap = S.theatre ? THEATRE_GAP : GAP, strip = S.theatre ? 0 : STRIP;
  const H = innerHeight - (S.theatre ? 0 : $('stage').getBoundingClientRect().top + scrollY + 16);
  // Every choice below uses the width without a scroll bar. Otherwise a bar that comes and goes would change the
  // choice, which would bring the bar back, without end.
  const free = W + innerWidth - document.documentElement.clientWidth;
  const cols = big ? (phone.matches ? 2 : CELLS[n]) : S.theatre && n === 1 && wallSize() === 'large' ? 1 : (IN_A_ROW[wallSize()] || 3) - (free < 760 ? 1 : 0);
  const span = big ? (phone.matches ? 2 : Math.max(1, cols - 1)) : 1;
  const rows = big ? span + Math.max(0, Math.ceil((n - 1 - span * (cols - span)) / cols)) : Math.ceil(n / cols);
  const across = Math.floor((W - gap * (cols - 1)) / cols);
  const whole = Math.floor(((H - gap * (rows - 1)) / rows - strip) * 16 / 9);   // the width at which every row is in the window
  // Medium and Large shrink to show the whole wall, but always stay clearly larger than the next smaller size.
  const least = big ? 0 : wallSize() === 'small' ? 240 : (free - gap * cols) / (cols + 1) * 1.15;
  let cell = across;
  if (!phone.matches && whole < across && (whole >= least || least === 240)) cell = Math.max(whole, Math.min(least, across));
  const used = S.theatre ? Math.max(1, Math.min(cols, n)) : cols;
  css('--small', `${cell}px`);
  css('--cols', big ? cols : used);
  css('--span', span);
  $('stage').style.maxWidth = phone.matches ? '' : `${cell * (big ? cols : used) + gap * ((big ? cols : used) - 1)}px`;
}
async function checkStates() {
  if (view === 'wall' && S.wall.length && !document.hidden) {
    try {
      const got = await api(`/api/status?names=${S.wall.map((r) => r.name).join(',')}`);
      for (const [name, now] of Object.entries(got)) {
        if (at(name) < 0) continue;   // taken off while the answer was on its way
        const was = states.get(name);
        now.since = was ? (was.status === now.status ? was.since : clock()) : '';
        states.set(name, now);
      }
      drawWall();
    } catch { /* keep showing what is playing; the next check is a minute away */ }
  }
}

/* ---------- add or swap beside the wall ---------- */
const drawer = {};
let openedFrom;
function pickFor(index) {
  if (index == null && S.wall.length >= S.places) return notice(`All ${S.places} places on the wall are filled. Swap or take off a stream, or choose more places.`);
  swapAt = index;
  openedFrom = document.activeElement?.dataset?.key;
  openDrawer(true);
}
function openDrawer(open) {
  const inside = $('drawer').contains(document.activeElement);
  $('drawer').hidden = !open;
  if (!open) {
    swapAt = null; filtersOpen = false; drawWall(); $('drawer').replaceChildren();
    for (const k in drawer) delete drawer[k];
    if (inside) focusKey(openedFrom || 'add');
    return;
  }
  drawDrawer();
  drawWall();
  $('drawer').scrollIntoView({ block: 'nearest' });
  $('drawer').querySelector('input')?.focus();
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

/* ---------- start ---------- */
function route() {
  view = location.hash === '#wall' ? 'wall' : 'browse';
  if (view === 'browse') { sound = null; if (!$('drawer').hidden) openDrawer(false); }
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
}
addEventListener('hashchange', route);
addEventListener('resize', () => { fit(); fillTheatre(); });
addEventListener('scroll', fillTheatre, { passive: true });
for (const type of ['pointermove', 'pointerover', 'pointerdown', 'keydown']) addEventListener(type, wake, { passive: true });
document.addEventListener('fullscreenchange', fit);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkStates(); checkFaves(); refreshPictures(); } });
document.addEventListener('keydown', (e) => {
  const clearing = e.target.type === 'search' && e.target.value;   // the first Escape empties the search box
  if (e.key === 'Escape' && !$('preview').open && !$('booth').matches(':popover-open')) {
    if (!$('drawer').hidden) { if (!clearing) openDrawer(false); } else if (S.theatre) setTheatre(false);
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && $('preview').open && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
});
new ResizeObserver(fit).observe($('stage'));
$('corner').append(icon('sliders', 24));
$('leave').addEventListener('click', () => setTheatre(false));
phone.addEventListener('change', () => { drawTheatre(); changed(); });
setInterval(() => { checkStates(); checkFaves(); }, 60000);
setInterval(refreshPictures, 15000);
route();
