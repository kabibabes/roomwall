// Fill-ins for an old browser engine (for example Chrome 83 on an Android 11 device). The server sends this file only to such
// browsers, with OLD_RULES in front of it: the style rules that legacy.py turned into classes.
(() => {
  const rules = window.OLD_RULES || { has: [], queries: [], containers: [] };
  const add = (proto, name, fn) => { if (proto && !proto[name]) Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true }); };

  // Newer script functions.
  const replaceChildren = function (...nodes) { while (this.lastChild) this.removeChild(this.lastChild); this.append(...nodes); };
  for (const p of [Element.prototype, Document.prototype, DocumentFragment.prototype]) add(p, 'replaceChildren', replaceChildren);
  const at = function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; };
  for (const p of [Array.prototype, String.prototype]) add(p, 'at', at);
  add(Array.prototype, 'findLast', function (fn, me) { for (let i = this.length - 1; i >= 0; i--) if (fn.call(me, this[i], i, this)) return this[i]; });
  add(Array.prototype, 'findLastIndex', function (fn, me) { for (let i = this.length - 1; i >= 0; i--) if (fn.call(me, this[i], i, this)) return i; return -1; });
  add(Array.prototype, 'toSorted', function (fn) { return [...this].sort(fn); });
  add(Array.prototype, 'toReversed', function () { return [...this].reverse(); });
  add(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(b); });
  if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  if (!window.structuredClone) window.structuredClone = v => JSON.parse(JSON.stringify(v));
  if (!AbortSignal.timeout) AbortSignal.timeout = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  if (!crypto.randomUUID) crypto.randomUUID = () => ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));

  // Pop-ups (the popover attribute). An open one carries the class popover-open; scripts may still ask for
  // ":popover-open", which is turned into that class here.
  if (!('popover' in HTMLElement.prototype)) {
    const fix = s => typeof s === 'string' ? s.split(':popover-open').join('.popover-open') : s;
    for (const [proto, names] of [[Element.prototype, ['matches', 'closest', 'querySelector', 'querySelectorAll']], [Document.prototype, ['querySelector', 'querySelectorAll']]]) {
      for (const name of names) { const real = proto[name]; proto[name] = function (s) { return real.call(this, fix(s)); }; }
    }
    const set = (el, open) => {
      if (el.classList.contains('popover-open') === open) return;
      const say = (type, cancelable) => { const e = new Event(type, { cancelable }); e.oldState = open ? 'closed' : 'open'; e.newState = open ? 'open' : 'closed'; return el.dispatchEvent(e); };
      if (!say('beforetoggle', open)) return;
      el.classList.toggle('popover-open', open);
      say('toggle', false);
    };
    add(HTMLElement.prototype, 'showPopover', function () { set(this, true); });
    add(HTMLElement.prototype, 'hidePopover', function () { set(this, false); });
    add(HTMLElement.prototype, 'togglePopover', function (force) { set(this, force === undefined ? !this.classList.contains('popover-open') : !!force); });
    const style = document.createElement('style');
    style.textContent = '[popover]:not(.popover-open) { display: none !important; } [popover] { position: fixed; z-index: 2147483000; margin: 0; }';
    document.documentElement.append(style);
    document.addEventListener('click', e => {
      const opener = e.target.closest && e.target.closest('[popovertarget]');
      const mine = opener && document.getElementById(opener.getAttribute('popovertarget'));
      for (const p of document.querySelectorAll('.popover-open')) if (p !== mine && !p.contains(e.target) && p.getAttribute('popover') !== 'manual') set(p, false);   // a press elsewhere closes it
      if (mine) set(mine, !mine.classList.contains('popover-open'));
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') for (const p of document.querySelectorAll('.popover-open')) set(p, false); });
  }

  // :has(...) and container queries, as classes.
  const sizes = window.ResizeObserver && new ResizeObserver(list => {
    for (const { target, contentRect } of list) {
      for (const q of rules.queries) {
        const mine = !q.name || target.oldNames.has(q.name);
        target.classList.toggle(q.c, mine && (q.min === undefined || contentRect.width >= q.min) && (q.max === undefined || contentRect.width <= q.max));
      }
    }
  });
  const sync = () => {
    for (const h of rules.has) {
      const inner = h.y[0] === '>' ? ':scope ' + h.y : h.y;
      for (const el of h.s ? document.querySelectorAll(h.s) : [document.documentElement]) {
        const on = !!el.querySelector(inner);
        if (el.classList.contains(h.c) !== on) el.classList.toggle(h.c, on);
      }
      for (const el of document.getElementsByClassName(h.c)) if (h.s && !el.matches(h.s)) el.classList.remove(h.c);
    }
    if (sizes) for (const c of rules.containers) {
      for (const el of document.querySelectorAll(c.s)) {
        if (!el.oldNames) { el.oldNames = new Set(); sizes.observe(el); }
        if (c.name) el.oldNames.add(c.name);
      }
    }
  };
  let due = 0;
  const later = () => { if (!due) due = requestAnimationFrame(() => { due = 0; sync(); }); };
  document.documentElement.classList.add('old-engine');     // set at once: page scripts read it as they load
  const start = () => {
    new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    for (const type of ['change', 'input', 'focusin', 'focusout', 'toggle', 'close']) document.addEventListener(type, later, true);
    sync();
  };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
})();
