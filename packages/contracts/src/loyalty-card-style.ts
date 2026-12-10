/**
 * Loyalty card and stamp styles: the CSS files made by the loyalty-card-art skill
 * (ug-skills, `art.py css`). Organisers upload them in the admin panel when they
 * create a loyalty card; the API stores them as text and the app draws that
 * loyalty card with them. The format is shared by the skill, the admin panel, the
 * API and the app, so keep it backwards compatible.
 *
 *   .ug-loyalty-card {
 *     --lc-version: 1;
 *     --lc-year: 2028;
 *     --lc-slots: 7;
 *     --lc-prize-slots: 4 7;              (or "none")
 *     --lc-aspect: 1.419;                 width / height of the open spread
 *     --lc-slot-1: 7.02 17.87 16.22 32.3; x y w h, % of the open spread
 *     --lc-cover: url("data:image/png;base64,...");
 *     --lc-interior: url("data:image/png;base64,...");
 *   }
 *   .ug-stamp { --st-version: 1; --st-year: 2028; --st-image: url("data:image/png;base64,..."); }
 *
 * Only these custom properties are read. The CSS itself is never injected into
 * a page, and pictures must be PNG data: URLs, so a style can't load anything
 * from another site.
 */

export const STYLE_VERSION = 1;
/** Max size of one style file. A loyalty card made by the skill is ~15 KB. */
export const MAX_STYLE_BYTES = 150_000;
export const MAX_SLOTS = 16;

export type SlotBox = [x: number, y: number, w: number, h: number];

export interface LoyaltyCardStyle {
  year?: number;
  slots: number;
  prizeSlots: number[];
  layout: { aspect: number; slots: SlotBox[] };
  /** data: URL, open spread of the outside (back cover + front cover) */
  coverImage: string;
  /** data: URL, open spread of the inside */
  interiorImage: string;
}

export interface StampStyle {
  year?: number;
  /** data: URL */
  image: string;
}

export class StyleError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

const PNG_URL = /^url\(\s*(["']?)(data:image\/png;base64,[A-Za-z0-9+/]+={0,2})\1\s*\)$/;

/** Custom properties of one rule, e.g. `.ug-stamp`. Values run to the end of the line. */
function props(css: string, selector: string): Map<string, string> {
  if (css.length > MAX_STYLE_BYTES) throw new StyleError('style-too-big');
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const start = noComments.search(new RegExp(`(^|[\\s}])\\${selector}\\s*\\{`));
  if (start < 0) throw new StyleError('style-not-found');
  const open = noComments.indexOf('{', start);
  const close = noComments.indexOf('}', open);
  if (close < 0) throw new StyleError('style-invalid');
  const out = new Map<string, string>();
  // Split on ";" followed by a new property or the end: data URLs contain ";base64".
  for (const decl of noComments.slice(open + 1, close).split(/;(?=\s*(?:--|[a-z-]+\s*:|$))/)) {
    const m = /^\s*(--[a-z0-9-]+)\s*:\s*([\s\S]*?)\s*$/.exec(decl);
    if (m) out.set(m[1]!, m[2]!);
  }
  return out;
}

function num(v: string | undefined, code: string): number {
  const n = Number(v);
  if (v === undefined || v.trim() === '' || !Number.isFinite(n)) throw new StyleError(code);
  return n;
}

function png(v: string | undefined, code: string): string {
  const m = v ? PNG_URL.exec(v.trim()) : null;
  if (!m) throw new StyleError(code);
  return m[2]!;
}

function version(v: string | undefined): void {
  if (v !== undefined && num(v, 'style-invalid') > STYLE_VERSION) throw new StyleError('style-newer-version');
}

export function parseLoyaltyCardStyle(css: string): LoyaltyCardStyle {
  const p = props(css, '.ug-loyalty-card');
  version(p.get('--lc-version'));
  const slots = num(p.get('--lc-slots'), 'style-invalid-slots');
  if (!Number.isInteger(slots) || slots < 1 || slots > MAX_SLOTS) throw new StyleError('style-invalid-slots');
  const prizeRaw = (p.get('--lc-prize-slots') ?? 'none').trim();
  const prizeSlots = prizeRaw === 'none' || prizeRaw === '' ? [] : prizeRaw.split(/\s+/).map((s) => num(s, 'style-invalid-prize-slots'));
  if (prizeSlots.some((s) => !Number.isInteger(s) || s < 1 || s > slots) || new Set(prizeSlots).size !== prizeSlots.length)
    throw new StyleError('style-invalid-prize-slots');
  const aspect = num(p.get('--lc-aspect'), 'style-invalid-aspect');
  if (aspect <= 0 || aspect > 5) throw new StyleError('style-invalid-aspect');
  const boxes: SlotBox[] = [];
  for (let i = 1; i <= slots; i++) {
    const parts = (p.get(`--lc-slot-${i}`) ?? '').trim().split(/\s+/).map((s) => num(s, 'style-invalid-layout'));
    if (parts.length !== 4 || parts.some((v) => v < 0 || v > 100)) throw new StyleError('style-invalid-layout');
    boxes.push(parts as SlotBox);
  }
  const year = p.has('--lc-year') ? num(p.get('--lc-year'), 'style-invalid') : undefined;
  return {
    year,
    slots,
    prizeSlots,
    layout: { aspect, slots: boxes },
    coverImage: png(p.get('--lc-cover'), 'style-invalid-cover'),
    interiorImage: png(p.get('--lc-interior'), 'style-invalid-interior'),
  };
}

export function parseStampStyle(css: string): StampStyle {
  const p = props(css, '.ug-stamp');
  version(p.get('--st-version'));
  const year = p.has('--st-year') ? num(p.get('--st-year'), 'style-invalid') : undefined;
  return { year, image: png(p.get('--st-image'), 'style-invalid-stamp') };
}
