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
function Preview({
  card,
  stamp,
  design,
  stamps: real,
  pending,
}: {
  card?: LoyaltyCardStyle;
  stamp?: StampStyle;
  design?: LoyaltyCard;
  stamps?: { eventName: string; claimedAt: string }[];
  pending?: number[];
}) {
  const { group } = config();
  const look = design ? loyaltyCardLook(design, group.theme) : undefined;
  const slots = card?.slots ?? design?.slots ?? group.loyaltyCard.slots;
  const prizeSlots =
    card?.prizeSlots ?? (design ? Object.keys(design.prizes ?? {}).map(Number) : group.loyaltyCard.prizeSlots);
  const fallback = loyaltyCardLook({}, group.theme);
  const stamps =
    real ??
    Array.from({ length: Math.min(3, slots) }, (_, i) => ({
      eventName: `Evento ${i + 1}`,
      claimedAt: new Date().toISOString(),
    }));
  return (
    <LoyaltyCard3D
      key={real ? 'member' : 'sample'}
      pendingPrizeSlots={pending}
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
  const [member, setMember] = useState<{ info: Member; detail?: MemberDetail }>();
  const [membersVersion, setMembersVersion] = useState(0);
  const base = `/admin/loyalty-cards/${loyaltyCard.id}`;
  const prizeSlots = Object.keys(loyaltyCard.prizes ?? {}).map(Number).sort((a, b) => a - b);

  const load = () => {
    api<{ events: Ev[] }>('GET', `${base}/events`).then((r) =>
      setEvents([...r.events].sort((a, b) => b.date.localeCompare(a.date))),
    );
    api<{ prizes: Prize[] }>('GET', `${base}/prizes`).then((r) => setPrizes(r.prizes));
    setMembersVersion((v) => v + 1);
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

          <Members
            loyaltyCard={loyaltyCard}
            events={events}
            version={membersVersion}
            selected={member?.info.userId}
            onSelect={setMember}
            onChanged={load}
          />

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

        <Panel
          title={member ? `La cartilla de ${memberName(member.info)}` : 'La cartilla'}
          aside={
            member && (
              <button className="small ghost" onClick={() => setMember(undefined)}>
                Ver ejemplo
              </button>
            )
          }
        >
          <Preview
            design={loyaltyCard}
            stamps={member?.detail?.stamps}
            pending={member?.detail?.prizes.filter((p) => p.status === 'pending').map((p) => p.slot)}
          />
        </Panel>
      </div>
    </div>
  );
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthShort = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''} ${date.slice(0, 4)}`;

// ---------------------------------------------------------------- members

interface Member { userId: string; userEmail?: string; username?: string; total: number; joinedAt?: string }
interface MemberStamp { eventId: string; eventName: string; claimedAt: string; byOrganizer?: boolean }
interface MemberDetail { total: number; stamps: MemberStamp[]; prizes: { slot: number; status: string }[] }

const memberName = (m: Member) => m.username ?? m.userEmail ?? m.userId.slice(0, 8);
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Same time of day, another date (yyyy-mm-dd from a date input). */
const withDay = (iso: string, day: string) => {
  const d = new Date(iso);
  const [y, m, dd] = day.split('-').map(Number);
  d.setFullYear(y!, m! - 1, dd!);
  return d.toISOString();
};
const STAMP_ERRORS: Record<string, string> = {
  'already-claimed': 'Ya tiene el sello de ese evento.',
  'loyalty-card-full': 'La cartilla está llena.',
  'invalid-date': 'Fecha no válida.',
};

/** Who joined this loyalty card, how many stamps each one has, and giving or taking stamps by hand. */
function Members(p: {
  loyaltyCard: LoyaltyCard;
  events: Ev[];
  version: number;
  selected?: string;
  onSelect: (m?: { info: Member; detail?: MemberDetail }) => void;
  onChanged: () => void;
}) {
  const { loyaltyCard } = p;
  const base = `/admin/loyalty-cards/${loyaltyCard.id}/members`;
  const [members, setMembers] = useState<Member[]>();
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<MemberDetail>();
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);
  const prizeSlots = Object.keys(loyaltyCard.prizes ?? {}).map(Number);

  useEffect(() => {
    api<{ members: Member[] }>('GET', base).then((r) =>
      setMembers([...r.members].sort((a, b) => b.total - a.total || memberName(a).localeCompare(memberName(b)))),
    );
  }, [loyaltyCard.id, p.version, reload]);

  const removeMember = async (m: Member) => {
    if (!window.confirm(`¿Quitar la cartilla "${loyaltyCard.name}" a ${memberName(m)}? Se borran sus ${m.total} sellos y sus premios de esta cartilla.`))
      return;
    setError(undefined);
    try {
      await api('DELETE', `${base}/${m.userId}`);
      p.onSelect(undefined);
      setDetail(undefined);
      p.onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? `Error: ${err.code}` : String(err));
    }
  };

  const open = async (m: Member) => {
    setError(undefined);
    if (p.selected === m.userId) {
      p.onSelect(undefined);
      setDetail(undefined);
      return;
    }
    p.onSelect({ info: m });
    const d = await api<MemberDetail>('GET', `${base}/${m.userId}`);
    setDetail(d);
    p.onSelect({ info: m, detail: d });
  };
  const run = async (m: Member, call: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await call();
      const d = await api<MemberDetail>('GET', `${base}/${m.userId}`);
      setDetail(d);
      p.onSelect({ info: { ...m, total: d.total }, detail: d });
      p.onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? STAMP_ERRORS[err.code] ?? `Error: ${err.code}` : String(err));
    }
  };

  const q = query.trim().toLowerCase();
  const shown = members?.filter((m) => !q || memberName(m).toLowerCase().includes(q) || m.userEmail?.toLowerCase().includes(q));

  return (
    <Panel
      title={`Miembros${members ? ` (${members.length})` : ''}`}
      aside={
        <button className="small" onClick={() => setAdding((v) => !v)}>
          {adding ? 'Cancelar' : '+ Dar cartilla'}
        </button>
      }
    >
      {adding && (
        <AddMember
          isMember={(id) => !!members?.some((m) => m.userId === id)}
          onAdd={async (u) => {
            await api('POST', base, { userId: u.userId, userEmail: u.userEmail });
            setReload((v) => v + 1);
          }}
        />
      )}
      {members && members.length > 5 && (
        <input className="members-search" placeholder="Buscar por nombre o email" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      {members?.length === 0 && <p className="adm-muted">Nadie se ha unido todavía. Comparte el QR de unirse.</p>}
      <ul className="members">
        {shown?.map((m) => {
          const isOpen = p.selected === m.userId;
          return (
            <li key={m.userId} className={isOpen ? 'is-open' : ''}>
              <button className="member-row" onClick={() => open(m)} aria-expanded={isOpen}>
                <span className="ev-text">
                  <strong>{memberName(m)}</strong>
                  {m.username && m.userEmail && <span className="adm-muted">{m.userEmail}</span>}
                </span>
                <span className="meter" aria-label={`${m.total} de ${loyaltyCard.slots}`}>
                  {Array.from({ length: loyaltyCard.slots }, (_, i) => (
                    <i key={i} className={`${i < m.total ? 'on' : ''} ${prizeSlots.includes(i + 1) ? 'prize' : ''}`} />
                  ))}
                </span>
                <strong className="member-total">
                  {m.total}/{loyaltyCard.slots}
                </strong>
              </button>
              {isOpen && (
                <div className="member-detail">
                  {!detail && <p className="adm-muted">Cargando…</p>}
                  {detail && (
                    <>
                      {detail.stamps.length === 0 && <p className="adm-muted">Sin sellos todavía.</p>}
                      <ol className="stamps">
                        {detail.stamps.map((s, i) => (
                          <StampRow
                            key={s.eventId}
                            n={i + 1}
                            stamp={s}
                            prize={prizeSlots.includes(i + 1)}
                            onDate={(day) =>
                              run(m, () => api('POST', `${base}/${m.userId}/stamps/${s.eventId}`, { claimedAt: withDay(s.claimedAt, day) }))
                            }
                            onRemove={() => {
                              if (window.confirm(`¿Quitar el sello "${s.eventName}" a ${memberName(m)}?`))
                                void run(m, () => api('DELETE', `${base}/${m.userId}/stamps/${s.eventId}`));
                            }}
                          />
                        ))}
                      </ol>
                      {detail.stamps.length < loyaltyCard.slots && (
                        <GiveStamp
                          events={p.events.filter((ev) => !detail.stamps.some((s) => s.eventId === ev.id))}
                          onGive={(body) => run(m, () => api('POST', `${base}/${m.userId}/stamps`, body))}
                        />
                      )}
                      {error && <p className="notice error">{error}</p>}
                      <div className="member-remove">
                        <button className="small danger" onClick={() => removeMember(m)}>
                          Quitar la cartilla
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Find a registered member by email and give them this loyalty card, without the join QR. */
function AddMember({ isMember, onAdd }: { isMember: (userId: string) => boolean; onAdd: (u: Member) => Promise<void> }) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<Member[]>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (q.trim().length < 2) return setUsers(undefined);
    const t = setTimeout(() => {
      api<{ users: Member[] }>('GET', `/admin/users?q=${encodeURIComponent(q.trim())}`)
        .then((r) => setUsers(r.users))
        .catch((e: ApiError) => setError(`Error: ${e.code}`));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="add-member">
      <span className="adm-kicker">Dar la cartilla a alguien registrado</span>
      <input autoFocus placeholder="Empieza a escribir su email o nombre de usuario" value={q} onChange={(e) => setQ(e.target.value)} />
      {users?.length === 0 && <p className="adm-muted">No hay nadie así. Tiene que haberse registrado antes en la app.</p>}
      <ul className="user-results">
        {users?.map((u) => {
          const already = isMember(u.userId);
          return (
            <li key={u.userId}>
              <span className="ev-text">
                <strong>{u.username ?? u.userEmail}</strong>
                {u.username && <span className="adm-muted">{u.userEmail}</span>}
              </span>
              <button
                className="small"
                disabled={already || busy === u.userId}
                onClick={async () => {
                  setBusy(u.userId);
                  setError(undefined);
                  try {
                    await onAdd({ ...u, total: 0 });
                  } catch (err) {
                    setError(err instanceof ApiError ? `Error: ${err.code}` : String(err));
                  } finally {
                    setBusy(undefined);
                  }
                }}
              >
                {already ? 'Ya la tiene' : 'Dar cartilla'}
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="notice error">{error}</p>}
    </div>
  );
}

function StampRow(p: { n: number; stamp: MemberStamp; prize: boolean; onDate: (day: string) => void; onRemove: () => void }) {
  const [day, setDay] = useState(dayOf(p.stamp.claimedAt));
  const changed = day !== dayOf(p.stamp.claimedAt);
  return (
    <li>
      <span className={`slot-no ${p.prize ? 'prize' : ''}`}>{p.n}</span>
      <span className="ev-text">
        <strong>{p.stamp.eventName}</strong>
        <span className="adm-muted">{p.stamp.byOrganizer ? 'Puesto a mano' : 'Con NFC'}</span>
      </span>
      <span className="row">
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Fecha del sello" />
        {changed && (
          <button className="small" onClick={() => p.onDate(day)}>
            Guardar fecha
          </button>
        )}
        <button className="small ghost" onClick={p.onRemove}>
          Quitar
        </button>
      </span>
    </li>
  );
}

function GiveStamp({ events, onGive }: { events: Ev[]; onGive: (body: { eventId?: string; eventName?: string; claimedAt: string }) => void }) {
  const [eventId, setEventId] = useState(events[0]?.id ?? '');
  const [name, setName] = useState('');
  const [day, setDay] = useState(dayOf(new Date().toISOString()));
  const manual = eventId === '';
  const ev = events.find((e) => e.id === eventId);
  useEffect(() => {
    if (ev) setDay(ev.date);
  }, [eventId]);
  return (
    <form
      className="give-stamp"
      onSubmit={(e) => {
        e.preventDefault();
        onGive({ ...(manual ? { eventName: name } : { eventId }), claimedAt: new Date(`${day}T12:00:00`).toISOString() });
      }}
    >
      <span className="adm-kicker">Dar un sello</span>
      <div className="fields">
        <label>
          Evento
          <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.date})
              </option>
            ))}
            <option value="">Otro (actividad especial…)</option>
          </select>
        </label>
        {manual && (
          <label>
            Motivo
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Charla en el meetup" required />
          </label>
        )}
        <label>
          Fecha
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
        </label>
        <button>+ Dar sello</button>
      </div>
    </form>
  );
}
