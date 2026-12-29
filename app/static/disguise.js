/* The tab's name, icon and colour while Roomwall is hidden. The page loads this file before it draws anything, so a
   refresh behind the sheet never shows Roomwall. */
{
  const icon = document.querySelector('link[rel=icon]'), colour = document.querySelector('meta[name=theme-color]');
  const own = [document.title, icon.href, colour.content], kept = 'roomwall-hidden';
  /* With a name the tab takes that name. Without one it is Roomwall again. */
  /* The sheet is dark when the computer or phone is in dark mode, so hiding in a dark room does not light it up.
     The button on the sheet picks the other one, and that choice is kept for as long as it differs from the device. */
  const system = matchMedia('(prefers-color-scheme: dark)'), chosen = 'roomwall-sheet';
  let picked = null, hidden = false;
  try { picked = localStorage.getItem(chosen); } catch { /* nothing is kept */ }
  const dark = () => (picked ? picked === 'dark' : system.matches);
  const paint = () => {
    document.documentElement.classList.toggle('sheet-dark', dark());
    if (hidden) colour.content = dark() ? '#282c2a' : '#f3f4f3';
  };
  window.sheetTheme = {
    dark,
    toggle() {
      const want = !dark();
      picked = want === system.matches ? null : want ? 'dark' : 'light';
      try { if (picked) localStorage.setItem(chosen, picked); else localStorage.removeItem(chosen); } catch { /* nothing is kept */ }
      paint();
    },
  };
  system.addEventListener('change', paint);
  window.addEventListener('storage', (e) => { if (e.key === chosen) { picked = e.newValue; paint(); } });
  window.disguise = (name) => {
    hidden = Boolean(name);
    [document.title, icon.href, colour.content] = name ? [name, icon.href.replace(/[^/]*$/, 'sheet.svg'), '#f3f4f3'] : own;
    document.documentElement.classList.toggle('covered', hidden);
    paint();
    try { if (name) sessionStorage.setItem(kept, name); else sessionStorage.removeItem(kept); } catch { /* nothing is kept */ }
  };
  /* An address that ends in ?hidden opens behind the sheet, for a screen other people may see as it opens. */
  let was = null;
  try { was = sessionStorage.getItem(kept); } catch { /* nothing is kept */ }
  if (!was && new URLSearchParams(location.search).has('hidden')) was = 'Budget';
  if (was) window.disguise(was);
}
