/**
 * Resolve a public-folder asset so it works on any deploy base path
 * (root host, GitHub Pages subpath, relative `./` builds).
 */
export function assetUrl(path) {
  const clean = String(path || '').replace(/^\//, '');
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${clean}`;
}

/** Card face art from `public/cards/{id}.jpg` (web-optimized) */
export function cardImg(id) {
  return assetUrl(`cards/${id}.jpg`);
}

/** Shared card back from `public/cards/card-back.jpg` */
export function cardBackUrl() {
  return assetUrl('cards/card-back.jpg');
}
