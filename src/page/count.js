// Visit counting without knowing anybody: the page asks its own server for a tiny file (seen.txt),
// and the server's log is the count. Nothing is kept in the browser and nothing says who it was.
//   open: a creature stands on the page · save: a picture was made · dice: thrown, once a visit
const said = new Set();

export function count(what, once) {
  if (!import.meta.env.PROD || navigator.webdriver || (once && said.has(what))) return;
  said.add(what);
  const q = new URLSearchParams({ e: what });
  if (what === 'open') {
    const from = came();
    if (from) q.set('from', from);
    q.set('lang', document.documentElement.lang);
  }
  fetch(`/seen.txt?${q}`, { cache: 'no-store', keepalive: true, credentials: 'omit' }).catch(
    () => {},
  );
}
// the site that led here, only its name
function came() {
  try {
    const { hostname } = new URL(document.referrer);
    return hostname === location.hostname ? '' : hostname;
  } catch {
    return '';
  }
}
