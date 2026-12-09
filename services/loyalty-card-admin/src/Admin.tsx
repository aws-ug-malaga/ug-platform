import { useAuthenticator } from '@aws-amplify/ui-react';
import {
  parseLoyaltyCardStyle,
  parseStampStyle,
  StyleError,
  type LoyaltyCardStyle,
  type StampStyle,
} from '@ug-platform/contracts';
import {
  ApiError,
  LoyaltyCard3D,
  api,
  assetUrl,
  config,
  loyaltyCardLook,
  type LoyaltyCardDesign,
} from '@ug-platform/web-common';
import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import './admin.css';

interface LoyaltyCard extends LoyaltyCardDesign {
  id: string;
  name: string;
  year: number;
  kind?: 'annual' | 'special';
  slots: number;
  prizes: Record<string, string>;
}
interface Ev { id: string; name: string; date: string; kind?: 'attendance' | 'activity'; open: boolean }
interface Prize { userId: string; userEmail?: string; loyaltyCardId: string; slot: number; unlockedAt: string }

const LABELS_3D = {
  open: 'Abrir',
  close: 'Cerrar',
  flip: 'Dar la vuelta',
  reset: 'Recolocar',
  hint: 'Toca para abrirla. Arrastra para girarla.',
};

/**
 * Organiser panel: loyalty cards (with their own style from the loyalty-card-art
 * skill), events, the activation window, join QR link, NFC tag link and prizes.
 *
 * Organisers are users in the Cognito group "organizers". Add the first one with:
 *   aws cognito-idp admin-add-user-to-group --user-pool-id <id> --username <email> --group-name organizers
 */
export function Admin() {
  const { signOut } = useAuthenticator((c) => [c.user]);
  const { group } = config();
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCard[]>();
  const [selectedId, setSelectedId] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();

  const load = () =>
    api<{ loyaltyCards: LoyaltyCard[] }>('GET', '/admin/loyalty-cards')
      .then((r) => {
        const list = [...r.loyaltyCards].sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
        setLoyaltyCards(list);
        setSelectedId((id) => id ?? list[0]?.id);
        if (list.length === 0) setCreating(true);
      })
      .catch((e: ApiError) => setError(e.code));
  useEffect(() => void load(), []);

  const selected = loyaltyCards?.find((c) => c.id === selectedId);
  const logo = assetUrl(group.theme.logo);

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-brand">
          {logo && <img src={logo} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <div>
            <span className="adm-kicker">Panel de organización</span>
            <strong>{group.name}</strong>
          </div>
        </div>
        <button className="ghost" onClick={signOut}>
          Salir
        </button>
      </header>

      {error === 'organizers-only' ? (
        <p className="notice">Tu usuario no está en el grupo "organizers".</p>
      ) : (
        <div className="adm-layout">
          <aside className="adm-side">
            <div className="adm-side-head">
              <h2>Cartillas</h2>
              <button className={creating ? 'is-on' : ''} onClick={() => setCreating(true)}>
                + Nueva
              </button>
            </div>
            {!loyaltyCards && <p className="adm-muted">Cargando…</p>}
            <ul className="adm-cards">
              {loyaltyCards?.map((c) => (
                <li key={c.id}>
                  <CardTile
                    card={c}
                    active={!creating && c.id === selectedId}
                    onClick={() => {
                      setCreating(false);
                      setSelectedId(c.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          </aside>

          <main className="adm-main">
            {creating ? (
              <NewLoyaltyCard
                onCancel={loyaltyCards?.length ? () => setCreating(false) : undefined}
                onCreated={async (id) => {
                  await load();
                  setSelectedId(id);
                  setCreating(false);
                }}
              />
            ) : selected ? (
              <LoyaltyCardDetail key={selected.id} loyaltyCard={selected} />
            ) : (
              <p className="adm-muted">Elige una cartilla.</p>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

/** A loyalty card in the list: its front cover, name and a few facts. */
function CardTile({ card, active, onClick }: { card: LoyaltyCard; active: boolean; onClick: () => void }) {
  const { theme } = config().group;
  const cover = loyaltyCardLook(card, theme).coverImage;
  const prizes = Object.keys(card.prizes ?? {}).length;
  return (
    <button className={`adm-tile ${active ? 'is-active' : ''}`} onClick={onClick}>
      <span className="adm-tile-cover" style={cover ? { backgroundImage: `url("${cover}")` } : undefined} />
      <span className="adm-tile-text">
        <strong>{card.name}</strong>
        <span>
          {card.year} · {card.slots} casillas · {prizes} {prizes === 1 ? 'premio' : 'premios'}
        </span>
        <span className="adm-tags">
          {card.kind === 'special' && <span className="tag">Especial</span>}
          {card.cardStyle && <span className="tag tag-accent">Estilo propio</span>}
        </span>
      </span>
    </button>
  );
}

function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const STYLE_ERRORS: Record<string, string> = {
  'style-not-found': 'Ese fichero no es el estilo que toca (¿has cambiado la cartilla por el sello?).',
  'style-too-big': 'El estilo es demasiado grande.',
  'style-newer-version': 'El estilo es de una versión más nueva de la skill: actualiza el panel.',
  'prizes-do-not-match-style': 'Los premios no coinciden con las casillas de premio del estilo.',
  conflict: 'Ya existe una cartilla con ese id.',
  'invalid-loyalty-card': 'Revisa el id, el nombre y el año.',
};
const errorText = (code: string) => STYLE_ERRORS[code] ?? `Error: ${code}`;

function NewLoyaltyCard({ onCancel, onCreated }: { onCancel?: () => void; onCreated: (id: string) => void }) {
  const { group } = config();
  // Styles made with the loyalty-card-art skill (art.py deliver): the CSS text and what it says.
  const [cardStyle, setCardStyle] = useState<{ css: string; style: LoyaltyCardStyle; file: string }>();
  const [stampStyle, setStampStyle] = useState<{ css: string; style: StampStyle; file: string }>();
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const slots = cardStyle?.style.slots ?? group.loyaltyCard.slots;
  const prizeSlots = cardStyle?.style.prizeSlots ?? group.loyaltyCard.prizeSlots;
  const defaultYear = cardStyle?.style.year ?? new Date().getFullYear() + 1;

  async function readStyle(e: ChangeEvent<HTMLInputElement>, kind: 'card' | 'stamp') {
    const file = e.target.files?.[0];
    setFormError(undefined);
    if (kind === 'card') setCardStyle(undefined);
    else setStampStyle(undefined);
    if (!file) return;
    const css = await file.text();
    try {
      if (kind === 'card') setCardStyle({ css, style: parseLoyaltyCardStyle(css), file: file.name });
      else setStampStyle({ css, style: parseStampStyle(css), file: file.name });
    } catch (err) {
      e.target.value = '';
      setFormError(err instanceof StyleError ? errorText(err.code) : String(err));
    }
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = String(f.get('id'));
    // Prize names stay in DynamoDB, visible only here.
    const prizes = Object.fromEntries(prizeSlots.map((s) => [String(s), String(f.get(`prize-${s}`) ?? '')]));
    setFormError(undefined);
    setSaving(true);
    try {
      await api('POST', '/admin/loyalty-cards', {
        id,
        name: f.get('name'),
        year: Number(f.get('year')),
        kind: f.get('kind'),
        prizes,
        // Optional own look. Without it the loyalty card uses the group design (group.json).
        slots: cardStyle?.style.slots,
        cardStyle: cardStyle?.css,
        stampStyle: stampStyle?.css,
      });
      onCreated(id);
    } catch (err) {
      setFormError(err instanceof ApiError ? errorText(err.code) : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="adm-new" onSubmit={create}>
      <div className="adm-title">
        <h1>Nueva cartilla</h1>
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>

      <div className="adm-new-grid">
        <div className="adm-new-fields">
          <Panel title="1 · Estilo">
            <p className="adm-muted">
              Los dos CSS que saca la skill <code>loyalty-card-art</code> (<code>art.py deliver</code>). Traen las
              casillas y cuáles tienen premio. Sin ellos se usa el diseño del grupo.
            </p>
            <div className="drops">
              <label className={`drop ${cardStyle ? 'is-set' : ''}`}>
                <input type="file" accept=".css,text/css" onChange={(e) => readStyle(e, 'card')} />
                <span className="drop-title">Cartilla</span>
                <span className="drop-file">{cardStyle?.file ?? 'cartilla_2028.css'}</span>
              </label>
              <label className={`drop ${stampStyle ? 'is-set' : ''}`}>
                <input type="file" accept=".css,text/css" onChange={(e) => readStyle(e, 'stamp')} />
                <span className="drop-title">{cap(group.stamp.singular)}</span>
                <span className="drop-file">{stampStyle?.file ?? `${group.stamp.singular}_2028.css`}</span>
              </label>
            </div>
          </Panel>

          <Panel title="2 · Datos">
            <div className="fields">
              <label>
                Nombre
                <input name="name" placeholder={`${cap(group.stamp.plural)} ${defaultYear}`} required />
              </label>
              <label>
                Id
                <input name="id" placeholder={`${group.stamp.plural}-${defaultYear}`} required pattern="[a-z0-9-]{2,40}" />
              </label>
              <label>
                Año
                <input name="year" type="number" key={defaultYear} defaultValue={defaultYear} required />
              </label>
              <label>
                Tipo
                <select name="kind">
                  <option value="annual">Anual</option>
                  <option value="special">Especial (Community Day…)</option>
                </select>
              </label>
            </div>
          </Panel>

          <Panel title="3 · Premios">
            <p className="adm-muted">
              {slots} casillas, premio en {prizeSlots.length ? prizeSlots.join(', ') : 'ninguna'}. Solo lo veis
              vosotros: en la app pone "¡Hay premio!".
            </p>
            <div className="fields">
              {prizeSlots.map((s) => (
                <label key={s}>
                  Casilla {s}
                  <input name={`prize-${s}`} placeholder="p. ej. camiseta" required />
                </label>
              ))}
            </div>
          </Panel>

          {formError && <p className="notice error">{formError}</p>}
          <button className="big" disabled={saving}>
            {saving ? 'Creando…' : 'Crear cartilla'}
          </button>
        </div>

        <div className="adm-new-preview">
          <Panel title="Así se verá">
            <Preview card={cardStyle?.style} stamp={stampStyle?.style} />
          </Panel>
        </div>
      </div>
    </form>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** How a loyalty card looks in the app, with a few stamps stuck on. */
function Preview({ card, stamp, design }: { card?: LoyaltyCardStyle; stamp?: StampStyle; design?: LoyaltyCard }) {
  const { group } = config();
  const look = design ? loyaltyCardLook(design, group.theme) : undefined;
  const slots = card?.slots ?? design?.slots ?? group.loyaltyCard.slots;
  const prizeSlots =
    card?.prizeSlots ?? (design ? Object.keys(design.prizes ?? {}).map(Number) : group.loyaltyCard.prizeSlots);
  const fallback = loyaltyCardLook({}, group.theme);
  const stamps = Array.from({ length: Math.min(3, slots) }, (_, i) => ({
    eventName: `Evento ${i + 1}`,
    claimedAt: new Date().toISOString(),
  }));
  return (
    <LoyaltyCard3D
      title={design?.name ?? group.name}
      subtitle={design ? String(design.year) : undefined}
      coverImage={card?.coverImage ?? look?.coverImage ?? fallback.coverImage}
      interiorImage={card?.interiorImage ?? look?.interiorImage ?? fallback.interiorImage}
      layout={card?.layout ?? look?.layout ?? fallback.layout}
      slots={slots}
      prizeSlots={prizeSlots}
      stamps={stamps}
      stampImage={stamp?.image ?? look?.stampImage ?? fallback.stampImage}
      labels={LABELS_3D}
    />
  );
}

function LoyaltyCardDetail({ loyaltyCard }: { loyaltyCard: LoyaltyCard }) {
  const [events, setEvents] = useState<Ev[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [link, setLink] = useState<{ label: string; url: string }>();
  const [copied, setCopied] = useState(false);
  const [addingEvent, setAddingEvent] = useState(false);
  const base = `/admin/loyalty-cards/${loyaltyCard.id}`;
  const prizeSlots = Object.keys(loyaltyCard.prizes ?? {}).map(Number).sort((a, b) => a - b);

  const load = () => {
    api<{ events: Ev[] }>('GET', `${base}/events`).then((r) =>
      setEvents([...r.events].sort((a, b) => b.date.localeCompare(a.date))),
    );
    api<{ prizes: Prize[] }>('GET', `${base}/prizes`).then((r) => setPrizes(r.prizes));
  };
  useEffect(load, [loyaltyCard.id]);

  const showLink = (label: string, url: string) => {
    setCopied(false);
    setLink({ label, url });
  };
  async function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await api('POST', `${base}/events`, { id: f.get('id'), name: f.get('name'), date: f.get('date'), kind: f.get('kind') });
    form.reset();
    setAddingEvent(false);
    load();
  }
  const toggle = async (ev: Ev) => {
    await api('POST', `/admin/events/${ev.id}/window`, { open: !ev.open });
    load();
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      /* the link is on screen to copy by hand */
    }
  };

  return (
    <div className="adm-detail">
      <div className="adm-title">
        <div>
          <h1>{loyaltyCard.name}</h1>
          <p className="adm-muted">
            {loyaltyCard.year} · {loyaltyCard.slots} casillas · premio en{' '}
            {prizeSlots.length ? prizeSlots.join(', ') : 'ninguna'}
            {loyaltyCard.cardStyle ? ' · estilo propio' : ' · diseño del grupo'}
          </p>
        </div>
        <button
          className="secondary"
          onClick={() =>
            api<{ url: string }>('GET', `${base}/join-link`).then((r) => showLink('QR para unirse a la cartilla', r.url))
          }
        >
          Enlace del QR de unirse
        </button>
      </div>

      {link && (
        <div className="linkbox">
          <span className="adm-kicker">{link.label}</span>
          <code>{link.url}</code>
          <div className="row">
            <button className="small" onClick={copy}>
              {copied ? '¡Copiado!' : 'Copiar'}
            </button>
            <button className="small ghost" onClick={() => setLink(undefined)}>
              Cerrar
            </button>
          </div>
          {/* TODO (good first issue): render the QR code here and offer a printable PNG. */}
        </div>
      )}

      <div className="adm-detail-grid">
        <div>
          <Panel
            title="Eventos"
            aside={
              <button className="small" onClick={() => setAddingEvent((v) => !v)}>
                {addingEvent ? 'Cancelar' : '+ Evento'}
              </button>
            }
          >
            {addingEvent && (
              <form className="fields adm-event-form" onSubmit={createEvent}>
                <label>
                  Nombre
                  <input name="name" placeholder="Meetup de enero" required />
                </label>
                <label>
                  Id
                  <input name="id" placeholder="meetup-2027-01" required pattern="[a-z0-9-]{2,40}" />
                </label>
                <label>
                  Fecha
                  <input name="date" type="date" required />
                </label>
                <label>
                  Tipo
                  <select name="kind">
                    <option value="attendance">Asistencia</option>
                    <option value="activity">Actividad especial</option>
                  </select>
                </label>
                <button>Crear evento</button>
              </form>
            )}
            {events.length === 0 && !addingEvent && <p className="adm-muted">Todavía no hay eventos.</p>}
            <ul className="events">
              {events.map((ev) => (
                <li key={ev.id} className={ev.open ? 'is-open' : ''}>
                  <div className="ev-date">
                    <strong>{ev.date.slice(8, 10)}</strong>
                    <span>{monthShort(ev.date)}</span>
                  </div>
                  <div className="ev-text">
                    <strong>{ev.name}</strong>
                    <span className="adm-muted">{ev.kind === 'activity' ? 'Actividad especial' : 'Asistencia'}</span>
                  </div>
                  <span className={`pill ${ev.open ? 'pill-on' : ''}`}>{ev.open ? 'Abierta' : 'Cerrada'}</span>
                  <div className="ev-actions">
                    <button className={`small ${ev.open ? 'danger' : ''}`} onClick={() => toggle(ev)}>
                      {ev.open ? 'Cerrar ventana' : 'Abrir ventana'}
                    </button>
                    <button
                      className="small ghost"
                      onClick={() =>
                        api<{ url: string }>('GET', `/admin/events/${ev.id}/tag-link`).then((r) =>
                          showLink(`URL para la etiqueta NFC · ${ev.name}`, r.url),
                        )
                      }
                    >
                      NFC
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={`Premios pendientes${prizes.length ? ` (${prizes.length})` : ''}`}>
            {prizes.length === 0 && <p className="adm-muted">No hay premios pendientes de entregar.</p>}
            <ul className="prizes">
              {prizes.map((p) => (
                <li key={`${p.userId}-${p.slot}`}>
                  <span className="prize-icon" aria-hidden>
                    🎁
                  </span>
                  <div className="ev-text">
                    <strong>{loyaltyCard.prizes[String(p.slot)]}</strong>
                    <span className="adm-muted">
                      {p.userEmail ?? p.userId} · casilla {p.slot}
                    </span>
                  </div>
                  {/* Marking it delivered removes the "¡Tienes premio!" notice from the member's app. */}
                  <button
                    className="small"
                    onClick={() =>
                      api('POST', '/admin/prizes/deliver', {
                        userId: p.userId,
                        loyaltyCardId: p.loyaltyCardId,
                        slot: p.slot,
                      }).then(load)
                    }
                  >
                    Entregado
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <Panel title="La cartilla">
          <Preview design={loyaltyCard} />
        </Panel>
      </div>
    </div>
  );
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthShort = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''} ${date.slice(0, 4)}`;
