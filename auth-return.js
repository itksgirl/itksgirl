export function safeReturn(value, origin) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  try { const url = new URL(value, origin);
    return url.origin === origin && ['/', '/index.html', '/KimKs/', '/KimKs/index.html'].includes(url.pathname)
      ? url.pathname + url.hash : null;
  } catch { return null; }
}
export function loginRedirect(current) {
  const url = new URL(current); const target = safeReturn(url.searchParams.get('returnTo'), url.origin);
  const redirect = new URL(url.pathname, url.origin);
  if (target) { redirect.searchParams.set('login', '1'); redirect.searchParams.set('returnTo', target); }
  return redirect.href;
}
