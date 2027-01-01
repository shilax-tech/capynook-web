import { NextRequest, NextResponse } from 'next/server'
import { fetchB2Object } from '@/lib/b2'

export const runtime = 'nodejs'

const ALLOWED_BUCKETS = new Set(['covers', 'interior-art'])

function inferContentType(key: string, upstream: string | null): string {
  if (upstream && upstream !== 'application/octet-stream' && upstream !== 'binary/octet-stream') {
    return upstream
  }
  const lower = key.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.avif')) return 'image/avif'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8'
  return 'application/octet-stream'
}

function validatePath(segments: string[]): string | null {
  if (!segments || segments.length < 2) return null
  if (!ALLOWED_BUCKETS.has(segments[0])) return null
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('\\') || /[\x00-\x1f]/.test(seg)) {
      return null
    }
  }
  return segments.join('/')
}

async function handle(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
  method: 'GET' | 'HEAD',
) {
  const { path } = await context.params
  const key = validatePath(path)
  if (!key) {
    return new NextResponse('Bad Request', { status: 400 })
  }

  let upstream: Response
  try {
    upstream = await fetchB2Object(key, method)
  } catch (err) {
    console.error('B2 proxy error:', err)
    return new NextResponse('Bad Gateway', { status: 502 })
  }

  if (upstream.status === 404 || upstream.status === 403) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    })
  }

  if (!upstream.ok) {
    return new NextResponse('Upstream Error', { status: 502 })
  }

  const isManifest = key.endsWith('.json')
  const cacheControl = isManifest
    ? 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
    : 'public, max-age=31536000, s-maxage=31536000, immutable'

  const headers = new Headers()
  headers.set('Content-Type', inferContentType(key, upstream.headers.get('content-type')))
  const contentLength = upstream.headers.get('content-length')
  if (contentLength) headers.set('Content-Length', contentLength)
  const etag = upstream.headers.get('etag')
  if (etag) headers.set('ETag', etag)
  const lastModified = upstream.headers.get('last-modified')
  if (lastModified) headers.set('Last-Modified', lastModified)

  headers.set('Cache-Control', cacheControl)
  headers.set('CDN-Cache-Control', cacheControl)
  headers.set('Vercel-CDN-Cache-Control', cacheControl)
  headers.set('X-Media-Source', 'b2')

  return new NextResponse(method === 'HEAD' ? null : upstream.body, {
    status: 200,
    headers,
  })
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handle(req, context, 'GET')
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handle(req, context, 'HEAD')
}
