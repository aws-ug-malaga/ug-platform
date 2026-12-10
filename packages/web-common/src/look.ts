import { parseLoyaltyCardStyle, parseStampStyle, type LoyaltyCardStyle, type StampStyle } from '@ug-platform/contracts';
import { assetUrl, type RuntimeConfig } from './config.js';

type Theme = RuntimeConfig['group']['theme'];

/** What a loyalty card brings about its own look (all optional). */
export interface LoyaltyCardDesign {
  /** CSS from the loyalty-card-art skill, uploaded in the admin panel */
  cardStyle?: string;
  stampStyle?: string;
  /** Older per-loyalty-card design: file names in the group's assets/ */
  coverImage?: string;
  interiorImage?: string;
  stampImage?: string;
}

/** Everything LoyaltyCard3D needs to draw a loyalty card, ready to spread into it. */
export interface LoyaltyCardLook {
  coverImage?: string;
  interiorImage?: string;
  layout?: LoyaltyCardStyle['layout'];
  stampImage?: string;
  /** Only when the style sets them */
  slots?: number;
  prizeSlots?: number[];
}

const cache = new Map<string, LoyaltyCardStyle | StampStyle | null>();
function parsed<T extends LoyaltyCardStyle | StampStyle>(css: string | undefined, parse: (css: string) => T): T | undefined {
  if (!css) return undefined;
  if (!cache.has(css)) {
    try {
      cache.set(css, parse(css));
    } catch (err) {
      console.warn('Ignoring a loyalty card style that does not parse:', err);
      cache.set(css, null);
    }
  }
  return (cache.get(css) as T | null) ?? undefined;
}

/**
 * The loyalty card's own style if it has one, otherwise the group default
 * (theme in group.json). The cover, the inside and the slot layout always come
 * from the same place so the stamps fall into the printed slots.
 */
export function loyaltyCardLook(card: LoyaltyCardDesign, theme: Theme): LoyaltyCardLook {
  const style = parsed(card.cardStyle, parseLoyaltyCardStyle);
  const stamp = parsed(card.stampStyle, parseStampStyle);
  const stampImage = stamp?.image ?? assetUrl(card.stampImage ?? theme.stampImage);
  if (style) {
    return {
      coverImage: style.coverImage,
      interiorImage: style.interiorImage,
      layout: style.layout,
      stampImage,
      slots: style.slots,
      prizeSlots: style.prizeSlots,
    };
  }
  // The theme layout matches the theme interior. A loyalty card with its own interior
  // file uses the same layout (keep the same print template across years).
  const interior = card.interiorImage ?? theme.loyaltyCardInterior;
  return {
    coverImage: assetUrl(card.coverImage ?? theme.loyaltyCardCover),
    interiorImage: assetUrl(interior),
    layout: interior ? theme.loyaltyCardLayout : undefined,
    stampImage,
  };
}
