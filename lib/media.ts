const SUPABASE_STORAGE_RE =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/(.+)$/i

/**
 * Rewrites legacy Supabase Storage public URLs into our caching B2 proxy path
 * (/img/<bucket>/<object-key>). Already-proxied paths (/img/...) and any other
 * URLs pass through unchanged.
 */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const m = url.match(SUPABASE_STORAGE_RE)
  if (m) return `/img/${m[1]}`
  return url
}
