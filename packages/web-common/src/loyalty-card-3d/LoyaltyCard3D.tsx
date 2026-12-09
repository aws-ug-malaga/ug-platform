import { useCallback, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import './loyalty-card-3d.css';

export type SlotBox = [x: number, y: number, w: number, h: number];

export interface LoyaltyCard3DProps {
  /** Open spread of the outside: left half = back cover, right half = front cover */
  coverImage?: string;
  /** Open spread of the inside: left page + right page */
  interiorImage?: string;
  /** Slot boxes on interiorImage, [x, y, w, h] in % of the open spread. Without it, slots are drawn. */
  layout?: { aspect: number; slots: SlotBox[] };
  slots: number;
  prizeSlots: number[];
  /** Stamps in the order they were collected; stamp n goes into slot n */
  stamps: { eventName: string; claimedAt: string }[];
  pendingPrizeSlots?: number[];
  stampImage?: string;
  /** BCP 47 locale for the date shown under each stamp, e.g. the group's "es". Default: the browser's. */
  locale?: string;
  title: string;
  subtitle?: string;
  labels: { open: string; close: string; flip: string; reset: string; hint: string };
}

const START = { x: -12, y: 20 };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * A loyalty card you can open, close and turn around, built with CSS 3D transforms.
 * No WebGL: it works on any phone, stays crisp for pixel art and adds ~0 KB.
 *
 *   book
 *   ├── leaf "cover"  front: front cover          back: inside left page
 *   └── leaf "base"   front: inside right page    back: back cover
 *
 * Opening rotates the cover leaf -180° around the spine (its left edge).
 */
export function LoyaltyCard3D(p: LoyaltyCard3DProps) {
  const [open, setOpen] = useState(false);
  const [rot, setRot] = useState(START);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; rx: number; ry: number; moved: boolean } | null>(null);

  const aspect = p.layout?.aspect ?? 1.42; // A-series page spread ≈ 1.414
  const pageStyle = { '--page-aspect': String(aspect / 2) } as CSSProperties;

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, rx: rot.x, ry: rot.y, moved: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    setDragging(true);
    setRot({ x: clamp(d.rx - dy * 0.4, -70, 70), y: d.ry + dx * 0.5 });
  };
  const onUp = () => {
    if (drag.current && !drag.current.moved) setOpen((o) => !o); // a tap opens / closes
    drag.current = null;
    setDragging(false);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 15;
    if (e.key === 'Enter' || e.key === ' ') setOpen((o) => !o);
    else if (e.key === 'ArrowLeft') setRot((r) => ({ ...r, y: r.y - step }));
    else if (e.key === 'ArrowRight') setRot((r) => ({ ...r, y: r.y + step }));
    else if (e.key === 'ArrowUp') setRot((r) => ({ ...r, x: clamp(r.x + step, -70, 70) }));
    else if (e.key === 'ArrowDown') setRot((r) => ({ ...r, x: clamp(r.x - step, -70, 70) }));
    else return;
    e.preventDefault();
  };

  const flip = useCallback(() => setRot((r) => ({ ...r, y: r.y + 180 })), []);
  const reset = useCallback(() => {
    setRot(START);
    setOpen(false);
  }, []);

  // Centre whatever is visible: the cover when closed, the whole spread when open.
  const bookStyle: CSSProperties = {
    transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg) translateX(${open ? 50 : 0}%)`,
  };

  return (
    <figure className={`p3d ${dragging ? 'is-dragging' : ''}`} style={pageStyle}>
      <div
        className="p3d-stage"
        role="button"
        tabIndex={0}
        aria-label={`${p.title}. ${p.labels.hint}`}
        aria-pressed={open}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <div className="p3d-book" style={bookStyle}>
          <div className="p3d-spine" />
          <div className={`p3d-leaf p3d-cover ${open ? 'is-open' : ''}`}>
            <Face side="front" image={p.coverImage} half="right">
              {!p.coverImage && <DrawnCover title={p.title} subtitle={p.subtitle} />}
            </Face>
            <Face side="back" image={p.interiorImage} half="left" paper>
              <Slots {...p} page="left" />
            </Face>
          </div>
          <div className="p3d-leaf p3d-base">
            <Face side="front" image={p.interiorImage} half="right" paper>
              <Slots {...p} page="right" />
            </Face>
            <Face side="back" image={p.coverImage} half="left">
              {!p.coverImage && <DrawnCover title={p.title} subtitle={p.subtitle} back />}
            </Face>
          </div>
        </div>
      </div>
      <figcaption className="p3d-controls">
        <button type="button" onClick={() => setOpen((o) => !o)}>
          {open ? p.labels.close : p.labels.open}
        </button>
        <button type="button" onClick={flip}>
          {p.labels.flip}
        </button>
        <button type="button" onClick={reset}>
          {p.labels.reset}
        </button>
        <span className="p3d-hint">{p.labels.hint}</span>
      </figcaption>
    </figure>
  );
}

function Face(props: {
  side: 'front' | 'back';
  image?: string;
  half: 'left' | 'right';
  paper?: boolean;
  children?: React.ReactNode;
}) {
  const style: CSSProperties = props.image
    ? { backgroundImage: `url("${props.image}")`, backgroundPosition: props.half === 'left' ? '0% 0' : '100% 0' }
    : {};
  return (
    <div className={`p3d-face p3d-${props.side} ${props.paper ? 'is-paper' : 'is-cover'}`} style={style}>
      {props.children}
    </div>
  );
}

function DrawnCover({ title, subtitle, back }: { title: string; subtitle?: string; back?: boolean }) {
  return back ? (
    <div className="p3d-drawn" />
  ) : (
    <div className="p3d-drawn">
      <strong>{title}</strong>
      {subtitle && <span>{subtitle}</span>}
    </div>
  );
}

/** Slot boxes of one page, with the member's stamps stuck on them. */
function Slots(p: LoyaltyCard3DProps & { page: 'left' | 'right' }) {
  const numbers = Array.from({ length: p.slots }, (_, i) => i + 1);
  const boxes = p.layout?.slots;
  const perPage = Math.ceil(p.slots / 2);
  const mine = numbers.filter((n) => {
    if (boxes?.[n - 1]) return p.page === 'left' ? boxes[n - 1]![0] < 50 : boxes[n - 1]![0] >= 50;
    return p.page === 'left' ? n <= perPage : n > perPage;
  });

  return (
    <div className={`p3d-slots ${boxes ? 'is-mapped' : 'is-drawn'}`}>
      {mine.map((n) => {
        const box = boxes?.[n - 1];
        const style: CSSProperties | undefined = box
          ? {
              left: `${(p.page === 'left' ? box[0] : box[0] - 50) * 2}%`,
              top: `${box[1]}%`,
              width: `${box[2] * 2}%`,
              height: `${box[3]}%`,
            }
          : undefined;
        const stamp = p.stamps[n - 1];
        const date = stamp ? stampDate(stamp.claimedAt, p.locale) : undefined;
        const prize = p.prizeSlots.includes(n);
        return (
          <div
            key={n}
            className={`p3d-slot ${prize ? 'is-prize' : ''} ${stamp ? 'is-filled' : ''}`}
            style={style}
            title={stamp ? `${stamp.eventName} · ${date}` : undefined}
          >
            {!box && !stamp && <span className="p3d-num">{prize ? '🎁' : n}</span>}
            {stamp && p.stampImage && (
              <img
                src={p.stampImage}
                alt={stamp.eventName}
                draggable={false}
                // Stuck on by hand: a small, stable tilt per slot
                style={{ transform: `rotate(${((n * 37) % 11) - 5}deg)` }}
              />
            )}
            {stamp && (
              <time className="p3d-date" dateTime={stamp.claimedAt}>
                {date}
              </time>
            )}
            {stamp && p.pendingPrizeSlots?.includes(n) && <span className="p3d-badge">🎁</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Day the stamp was collected, short enough to fit under it: 20/01/27 (es), 01/20/27 (en). */
export function stampDate(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
}
