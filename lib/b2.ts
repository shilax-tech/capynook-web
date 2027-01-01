import crypto from 'node:crypto'

const EMPTY_PAYLOAD_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest()
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex')
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map(seg =>
      encodeURIComponent(seg).replace(
        /[!'()*]/g,
        c => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
      ),
    )
    .join('/')
}

export async function fetchB2Object(
  key: string,
  method: 'GET' | 'HEAD' = 'GET',
): Promise<Response> {
  const keyId = process.env.B2_KEY_ID
  const appKey = process.env.B2_APP_KEY
  const bucket = process.env.B2_BUCKET || 'capynook-images'
  const endpoint = (process.env.B2_S3_ENDPOINT || 'https://s3.us-west-004.backblazeb2.com').replace(/\/+$/, '')
  const region = process.env.B2_REGION || 'us-west-004'

  if (!keyId || !appKey) {
    throw new Error('Missing B2_KEY_ID or B2_APP_KEY')
  }

  const cleanKey = key.replace(/^\/+/, '')
  const canonicalUri = `/${bucket}/${encodeS3Path(cleanKey)}`
  const url = `${endpoint}${canonicalUri}`
  const host = new URL(endpoint).host

  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${EMPTY_PAYLOAD_HASH}\n` +
    `x-amz-date:${amzDate}\n`
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    EMPTY_PAYLOAD_HASH,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  const kDate = hmac(`AWS4${appKey}`, dateStamp)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, 's3')
  const kSigning = hmac(kService, 'aws4_request')
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex')

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${keyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`

  return fetch(url, {
    method,
    headers: {
      Host: host,
      'x-amz-content-sha256': EMPTY_PAYLOAD_HASH,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    cache: 'no-store',
  })
}
