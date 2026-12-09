import { useEffect, useRef, type KeyboardEvent } from 'react';
import './loyalty-card-3d.css';

export interface ShelfItem {
  id: string;
  title: string;
  subtitle?: string;
  /** Open spread of the outside; the right half is the front cover */
  coverImage?: string;
  count: number;
  total: number;
  /** A prize is waiting to be collected */
  prize?: boolean;
}

/**
 * Every loyalty card the member has, as small closed booklets on a shelf.
 * A native horizontal scroller (swipe on phones, arrow keys, Previous/Next).
 */
export function LoyaltyCardShelf3D(props: {
  items: ShelfItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  labels: { previous: string; next: string; shelf: string };
}) {
  const row = useRef<HTMLUListElement>(null);
  const index = Math.max(0, props.items.findIndex((i) => i.id === props.selectedId));

  // Keep the selected loyalty card in view.
  useEffect(() => {
    row.current?.children[index]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [index]);

  const go = (delta: number) => {
    const next = props.items[Math.min(props.items.length - 1, Math.max(0, index + delta))];
    if (next) props.onSelect(next.id);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
    else return;
    e.preventDefault();
  };

  return (
    <div className="shelf3d" onKeyDown={onKey}>
      <ul className="shelf3d-row" ref={row} aria-label={props.labels.shelf}>
        {props.items.map((it) => {
          const selected = it.id === props.selectedId;
          return (
            <li key={it.id}>
              <button
                type="button"
                className={`shelf3d-item ${selected ? 'is-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => props.onSelect(it.id)}
              >
                <span className="mini">
                  <span
                    className="mini-face mini-front"
                    style={it.coverImage ? { backgroundImage: `url("${it.coverImage}")` } : undefined}
                  >
                    {!it.coverImage && (
                      <span className="mini-drawn">
                        <b>{it.title}</b>
                        {it.subtitle && <i>{it.subtitle}</i>}
                      </span>
                    )}
                  </span>
                  <span className="mini-face mini-back" />
                  <span className="mini-face mini-spine" />
                  <span className="mini-face mini-pages" />
                  <span className="mini-face mini-top" />
                  {it.prize && <span className="mini-prize">🎁</span>}
                </span>
                <span className="shelf3d-title">{it.title}</span>
                <span className="shelf3d-meter" aria-hidden="true">
                  <span style={{ width: `${(it.count / Math.max(1, it.total)) * 100}%` }} />
                </span>
                <small>
                  {it.count}/{it.total}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      {props.items.length > 2 && (
        <div className="shelf3d-nav">
          <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label={props.labels.previous}>
            ‹
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={index === props.items.length - 1}
            aria-label={props.labels.next}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
