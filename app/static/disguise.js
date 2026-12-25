/* The tab's name, icon and colour while Roomwall is hidden. The page loads this file before it draws anything, so a
   refresh behind the sheet never shows Roomwall. */
{
  const icon = document.querySelector('link[rel=icon]'), colour = document.querySelector('meta[name=theme-color]');
  const own = [document.title, icon.href, colour.content], kept = 'roomwall-hidden';
  /* With a name the tab takes that name. Without one it is Roomwall again. */
  window.disguise = (name) => {
    [document.title, icon.href, colour.content] = name ? [name, icon.href.replace(/[^/]*$/, 'sheet.svg'), '#f3f4f3'] : own;
    document.documentElement.classList.toggle('covered', Boolean(name));
    try { if (name) sessionStorage.setItem(kept, name); else sessionStorage.removeItem(kept); } catch { /* nothing is kept */ }
  };
  try { if (sessionStorage.getItem(kept)) window.disguise(sessionStorage.getItem(kept)); } catch { /* nothing is kept */ }
}
