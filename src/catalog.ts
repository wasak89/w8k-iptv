type MediaType = 'live' | 'movie' | 'series';
interface PublicMedia {
  id: string;
  kind: MediaType;
  title: string;
  url: string;
  source: string;
  terms: string;
  status: 'approved' | 'approved-personal-player';
}
interface PublicCatalog {
  version: 1;
  updated: string;
  items: PublicMedia[];
}
function isPublicCatalog(input: unknown): input is PublicCatalog {
  if (!input || typeof input !== 'object') return false;
  const data = input as Partial<PublicCatalog>;
  if (data.version !== 1 || !Number.isFinite(Date.parse(data.updated || ''))) return false;
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 50000) return false;
  const seen = new Set<string>();
  for (const item of data.items) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) return false;
    if (typeof item.title !== 'string' || !item.title || !['movie', 'series', 'live'].includes(item.kind)) return false;
    if (!['approved', 'approved-personal-player'].includes(item.status)) return false;
    for (const value of [item.url, item.terms, item.source]) {
      try {
        const u = new URL(value);
        if (u.protocol !== 'https:' || u.username || u.password) return false;
      } catch { return false; }
    }
    seen.add(item.id);
  }
  return true;
}
