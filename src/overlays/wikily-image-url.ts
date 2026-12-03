export const wikilyMedia = 'https://media.wikily.gg';
export const wikilyArkMedia = '/3b03f159-fe77-45a9-ad5b-d1576063910f/';
const assetName = /^\d{4}-\d{2}-\d{2}\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}-[a-z\d_-]+\.(?:webp|png|jpe?g|avif)$/i;

export function wikilyImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 1024) return;
  try {
    let url = new URL(value.trim());
    if (url.origin === 'https://img.wikily.gg' && !url.username && !url.password) {
      const optimized = /^\/unsafe\/w:\d{1,5}\/([A-Za-z0-9_-]+)$/.exec(url.pathname);
      if (!optimized) return;
      url = new URL(atob(optimized[1].replace(/-/g, '+').replace(/_/g, '/')));
    }
    if (url.username || url.password) return;
    const path = url.origin === wikilyMedia ? url.pathname : url.origin === 'https://wikily.gg' && url.pathname.startsWith('/api/media/')
      ? url.pathname.slice('/api/media'.length) : '';
    if (path.startsWith(wikilyArkMedia) && assetName.test(path.slice(wikilyArkMedia.length))) return wikilyMedia + path;
  } catch { /* A pasted page or malformed image falls back to emoji. */ }
}
