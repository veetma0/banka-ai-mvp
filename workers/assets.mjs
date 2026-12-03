const embedded = typeof BANKA_SITE_FILES === 'undefined' ? {} : BANKA_SITE_FILES;

export async function serveSiteAsset(request, env) {
  let path;
  try {
    path = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return new Response('Bad path', { status: 400 });
  }
  if (path.includes('\\') || path.split('/').some((part) => part.startsWith('.')))
    return new Response('Not found', { status: 404 });
  const route =
    path === '/' || (!Object.hasOwn(embedded, path) && !path.split('/').at(-1).includes('.'))
      ? '/index.html'
      : path;
  const file = embedded[route];
  if (!file) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
  const [type, tag, encoded] = file;
  const headers = {
    'Content-Type': type,
    ETag: tag,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control':
      type.startsWith('image/') || type.startsWith('font/') ? 'public, max-age=3600' : 'no-cache',
  };
  if (request.headers.get('if-none-match') === tag) return new Response(null, { status: 304, headers });
  if (request.method === 'HEAD') return new Response(null, { headers });
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  return new Response(bytes, { headers });
}
