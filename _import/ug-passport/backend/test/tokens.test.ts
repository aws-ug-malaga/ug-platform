import { describe, expect, it } from 'vitest';
import { signToken, verifyToken } from '../src/tokens.js';

const KEY = 'test-key';

describe('tokens', () => {
  it('accepts a valid stamp token', () => {
    const t = signToken({ k: 'stamp', id: 'meetup-2027-01' }, KEY);
    expect(verifyToken(t, KEY, { kind: 'stamp', id: 'meetup-2027-01' })).toMatchObject({ ok: true });
  });

  it('rejects a token signed with another key', () => {
    const t = signToken({ k: 'stamp', id: 'e1' }, 'other-key');
    expect(verifyToken(t, KEY, { kind: 'stamp', id: 'e1' })).toEqual({ ok: false, reason: 'bad-signature' });
  });

  it('rejects a tampered payload', () => {
    const t = signToken({ k: 'stamp', id: 'e1' }, KEY);
    const forged = Buffer.from(JSON.stringify({ k: 'stamp', id: 'e2' })).toString('base64url') + '.' + t.split('.')[1];
    expect(verifyToken(forged, KEY, { kind: 'stamp', id: 'e2' })).toEqual({ ok: false, reason: 'bad-signature' });
  });

  it('rejects a join token used as a stamp token', () => {
    const t = signToken({ k: 'join', id: 'p2027' }, KEY);
    expect(verifyToken(t, KEY, { kind: 'stamp', id: 'p2027' })).toEqual({ ok: false, reason: 'wrong-kind' });
  });

  it('rejects a token for another event', () => {
    const t = signToken({ k: 'stamp', id: 'e1' }, KEY);
    expect(verifyToken(t, KEY, { kind: 'stamp', id: 'e2' })).toEqual({ ok: false, reason: 'wrong-id' });
  });

  it('rejects an expired join link', () => {
    const t = signToken({ k: 'join', id: 'p2027', exp: 1000 }, KEY);
    expect(verifyToken(t, KEY, { kind: 'join', id: 'p2027' }, 2000)).toEqual({ ok: false, reason: 'expired' });
  });

  it('rejects garbage', () => {
    expect(verifyToken('nope', KEY, { kind: 'join', id: 'x' })).toEqual({ ok: false, reason: 'malformed' });
  });
});
