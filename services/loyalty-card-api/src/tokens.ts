import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed tokens embedded in QR codes (join a loyalty card) and NFC tags (claim a stamp).
 *
 * Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, key))
 *
 * The key lives in AWS Secrets Manager and is generated at deploy time, so it is
 * never in the repository. Rotating it invalidates every printed QR and NFC tag.
 */
export type TokenKind = 'join' | 'stamp';

export interface TokenPayload {
  /** join = join a loyalty card, stamp = claim a stamp for an event */
  k: TokenKind;
  /** loyaltyCardId for join, eventId for stamp */
  id: string;
  /** Optional expiry, seconds since epoch */
  exp?: number;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function mac(data: string, key: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

export function signToken(payload: TokenPayload, key: string): string {
  const data = b64url(JSON.stringify(payload));
  return `${data}.${b64url(mac(data, key))}`;
}

export type VerifyResult =
  | { ok: true; payload: TokenPayload }
  | { ok: false; reason: 'malformed' | 'bad-signature' | 'expired' | 'wrong-kind' | 'wrong-id' };

export function verifyToken(
  token: string,
  key: string,
  expect: { kind: TokenKind; id: string },
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifyResult {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'malformed' };
  const [data, sig] = parts as [string, string];

  const expected = mac(data, key);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'bad-signature' };
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (payload.k !== expect.kind) return { ok: false, reason: 'wrong-kind' };
  if (payload.id !== expect.id) return { ok: false, reason: 'wrong-id' };
  if (payload.exp !== undefined && payload.exp < nowSeconds) return { ok: false, reason: 'expired' };
  return { ok: true, payload };
}
