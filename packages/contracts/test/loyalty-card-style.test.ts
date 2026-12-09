import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLoyaltyCardStyle, parseStampStyle } from '../src/index.js';

// Made with the loyalty-card-art skill: art.py css examples/malaga/art.json --year 2028 --year-color L
const card = readFileSync(new URL('./fixtures/cartilla_2028.css', import.meta.url), 'utf8');
const stamp = readFileSync(new URL('./fixtures/espeto_2028.css', import.meta.url), 'utf8');
const png = 'url("data:image/png;base64,iVBORw0KGgo=")';

describe('loyalty card style', () => {
  it('reads the CSS made by the skill', () => {
    const s = parseLoyaltyCardStyle(card);
    expect(s.year).toBe(2028);
    expect(s.slots).toBe(7);
    expect(s.prizeSlots).toEqual([4, 7]);
    expect(s.layout.aspect).toBe(1.419);
    expect(s.layout.slots).toHaveLength(7);
    expect(s.layout.slots[0]).toEqual([7.02, 17.87, 16.22, 32.3]);
    expect(s.coverImage).toMatch(/^data:image\/png;base64,/);
    expect(s.interiorImage).toMatch(/^data:image\/png;base64,/);
  });

  it('reads the stamp', () => {
    const s = parseStampStyle(stamp);
    expect(s.year).toBe(2028);
    expect(s.image).toMatch(/^data:image\/png;base64,/);
  });

  const minimal = (extra: Record<string, string>) =>
    `.ug-loyalty-card {\n${Object.entries({
      '--lc-slots': '2',
      '--lc-prize-slots': '2',
      '--lc-aspect': '1.4',
      '--lc-slot-1': '10 10 20 30',
      '--lc-slot-2': '60 10 20 30',
      '--lc-cover': png,
      '--lc-interior': png,
      ...extra,
    })
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n')}\n}`;

  it('accepts a hand-made minimal style', () => {
    expect(parseLoyaltyCardStyle(minimal({})).slots).toBe(2);
    expect(parseLoyaltyCardStyle(minimal({ '--lc-prize-slots': 'none' })).prizeSlots).toEqual([]);
  });

  it('takes any number of slots and prizes, e.g. 10 slots with a prize only in the 4th', () => {
    const boxes = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`--lc-slot-${i + 1}`, `${i * 9} 10 8 30`]));
    const s = parseLoyaltyCardStyle(minimal({ '--lc-slots': '10', '--lc-prize-slots': '4', ...boxes }));
    expect(s.slots).toBe(10);
    expect(s.prizeSlots).toEqual([4]);
    expect(s.layout.slots).toHaveLength(10);
  });

  it('refuses pictures from other sites', () => {
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-cover': 'url("https://evil.example/x.png")' }))).toThrow('style-invalid-cover');
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-cover': 'url("data:image/svg+xml;base64,AAAA")' }))).toThrow();
    expect(() => parseStampStyle('.ug-stamp { --st-image: url(javascript:alert(1)); }')).toThrow('style-invalid-stamp');
  });

  it('refuses broken layouts', () => {
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-slots': '3' }))).toThrow('style-invalid-layout');
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-prize-slots': '5' }))).toThrow('style-invalid-prize-slots');
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-slots': '40' }))).toThrow('style-invalid-slots');
    expect(() => parseLoyaltyCardStyle(minimal({ '--lc-version': '9' }))).toThrow('style-newer-version');
  });

  it('refuses the wrong file and huge files', () => {
    expect(() => parseLoyaltyCardStyle(stamp)).toThrow('style-not-found');
    expect(() => parseStampStyle(card)).toThrow('style-not-found');
    expect(() => parseStampStyle('x'.repeat(200_000))).toThrow('style-too-big');
  });
});
