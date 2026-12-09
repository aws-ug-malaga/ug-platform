import { useAuthenticator } from '@aws-amplify/ui-react';
import {
  parseLoyaltyCardStyle,
  parseStampStyle,
  StyleError,
  type LoyaltyCardStyle,
  type StampStyle,
} from '@ug-platform/contracts';
import { ApiError, LoyaltyCard3D, api, config } from '@ug-platform/web-common';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';

interface LoyaltyCard {
  id: string;
  name: string;
  year: number;
  slots: number;
  prizes: Record<string, string>;
  cardStyle?: string;
}
interface Ev { id: string; name: string; date: string; open: boolean }
interface Prize { userId: string; userEmail?: string; loyaltyCardId: string; slot: number; unlockedAt: string }

/**
 * Organiser panel (MVP): loyalty cards, events, open/close the activation window,
 * join QR link, NFC tag link and pending prizes.
 *
 * Organisers are users in the Cognito group "organizers". Add the first one with:
 *   aws cognito-idp admin-add-user-to-group --user-pool-id <id> --username <email> --group-name organizers
 */
export function Admin() {
  const { signOut } = useAuthenticator((c) => [c.user]);
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCard[]>();
  const [selected, setSelected] = useState<LoyaltyCard>();
  const [error, setError] = useState<string>();
  // Styles made with the loyalty-card-art skill (art.py css): the CSS text and what it says.
  const [cardStyle, setCardStyle] = useState<{ css: string; style: LoyaltyCardStyle }>();
  const [stampStyle, setStampStyle] = useState<{ css: string; style: StampStyle }>();
  const [formError, setFormError] = useState<string>();
  const prizeSlots = cardStyle?.style.prizeSlots ?? config().group.loyaltyCard.prizeSlots;

  const load = () =>
    api<{ loyaltyCards: LoyaltyCard[] }>('GET', '/admin/loyalty-cards')
      .then((r) => setLoyaltyCards(r.loyaltyCards))
      .catch((e: ApiError) => setError(e.code));
  useEffect(() => void load(), []);

  async function createLoyaltyCard(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const year = Number(f.get('year'));
    // Prize names stay in DynamoDB, visible only here.
    const prizes = Object.fromEntries(prizeSlots.map((s) => [String(s), String(f.get(`prize-${s}`) ?? '')]));
    setFormError(undefined);
    try {
      await api('POST', '/admin/loyalty-cards', {
        id: f.get('id'),
        name: f.get('name'),
        year,
        kind: f.get('kind'),
        prizes,
        // Optional own look. Without it the loyalty card uses the group design (group.json).
        slots: cardStyle?.style.slots,
        cardStyle: cardStyle?.css,
        stampStyle: stampStyle?.css,
      });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.code : String(err));
      return;
    }
    form.reset();
    setCardStyle(undefined);
    setStampStyle(undefined);
    await load();
  }

  async function readStyle(e: ChangeEvent<HTMLInputElement>, kind: 'card' | 'stamp') {
    const file = e.target.files?.[0];
    setFormError(undefined);
    if (kind === 'card') setCardStyle(undefined);
    else setStampStyle(undefined);
    if (!file) return;
    const css = await file.text();
    try {
      if (kind === 'card') setCardStyle({ css, style: parseLoyaltyCardStyle(css) });
      else setStampStyle({ css, style: parseStampStyle(css) });
    } catch (err) {
      e.target.value = '';
      setFormError(err instanceof StyleError ? STYLE_ERRORS[err.code] ?? err.code : String(err));
    }
  }

  if (error === 'organizers-only') return <p className="notice">Tu usuario no está en el grupo "organizers".</p>;
  return (
    <>
      <h1>Admin · {config().group.name}</h1>
      <section className="card">
        <h2>Cartillas</h2>
        <ul>
          {loyaltyCards?.map((p) => (
            <li key={p.id}>
              <button onClick={() => setSelected(p)}>{p.name}</button> ({p.year}){p.cardStyle && ' · estilo propio'}
            </li>
          ))}
        </ul>
        <form onSubmit={createLoyaltyCard}>
          <input name="id" placeholder="id (p.ej. espetos-2027)" required pattern="[a-z0-9-]{2,40}" />
          <input name="name" placeholder="Nombre" required />
          <input name="year" type="number" defaultValue={new Date().getFullYear() + 1} />
          <select name="kind">
            <option value="annual">Anual</option>
            <option value="special">Especial</option>
          </select>
          <fieldset>
            <legend>Estilo (opcional)</legend>
            <p>
              Los dos CSS que saca la skill <code>loyalty-card-art</code> (<code>art.py css</code>). Sin ellos se usa
              el diseño del grupo.
            </p>
            <label>
              Estilo de la cartilla (p.ej. cartilla_2028.css){' '}
              <input type="file" accept=".css,text/css" onChange={(e) => readStyle(e, 'card')} />
            </label>
            <label>
              Estilo del {config().group.stamp.singular} (p.ej. {config().group.stamp.singular}_2028.css){' '}
              <input type="file" accept=".css,text/css" onChange={(e) => readStyle(e, 'stamp')} />
            </label>
            {cardStyle && (
              <p>
                {cardStyle.style.slots} casillas, premio en {cardStyle.style.prizeSlots.join(', ') || 'ninguna'}
                {cardStyle.style.year && ` · ${cardStyle.style.year}`}
              </p>
            )}
            {(cardStyle || stampStyle) && <StylePreview card={cardStyle?.style} stamp={stampStyle?.style} />}
          </fieldset>
          {prizeSlots.map((s) => (
            <input key={s} name={`prize-${s}`} placeholder={`Premio casilla ${s}`} required />
          ))}
          {formError && <p className="notice">{formError}</p>}
          <button>Crear cartilla</button>
        </form>
      </section>
      {selected && <LoyaltyCardDetail loyaltyCard={selected} />}
      <button onClick={signOut}>Salir</button>
    </>
  );
}

const STYLE_ERRORS: Record<string, string> = {
  'style-not-found': 'Ese fichero no es un estilo de cartilla o de sello de la skill (¿los has cambiado de casilla?).',
  'style-too-big': 'El estilo es demasiado grande.',
  'style-newer-version': 'El estilo es de una versión más nueva de la skill: actualiza el panel.',
};

/** How the new loyalty card will look in the app, with a few stamps stuck on. */
function StylePreview({ card, stamp }: { card?: LoyaltyCardStyle; stamp?: StampStyle }) {
  const { group } = config();
  const slots = card?.slots ?? group.loyaltyCard.slots;
  const stamps = Array.from({ length: Math.min(3, slots) }, (_, i) => ({
    eventName: `Evento ${i + 1}`,
    claimedAt: new Date().toISOString(),
  }));
  return (
    <LoyaltyCard3D
      title={group.name}
      coverImage={card?.coverImage}
      interiorImage={card?.interiorImage}
      layout={card?.layout}
      slots={slots}
      prizeSlots={card?.prizeSlots ?? group.loyaltyCard.prizeSlots}
      stamps={stamps}
      stampImage={stamp?.image}
      labels={{ open: 'Abrir', close: 'Cerrar', flip: 'Dar la vuelta', reset: 'Inicio', hint: 'Toca para abrirla, arrastra para girarla' }}
    />
  );
}

function LoyaltyCardDetail({ loyaltyCard }: { loyaltyCard: LoyaltyCard }) {
  const [events, setEvents] = useState<Ev[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [link, setLink] = useState<string>();
  const base = `/admin/loyalty-cards/${loyaltyCard.id}`;

  const load = () => {
    api<{ events: Ev[] }>('GET', `${base}/events`).then((r) => setEvents(r.events));
    api<{ prizes: Prize[] }>('GET', `${base}/prizes`).then((r) => setPrizes(r.prizes));
  };
  useEffect(load, [loyaltyCard.id]);

  async function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await api('POST', `${base}/events`, { id: f.get('id'), name: f.get('name'), date: f.get('date'), kind: f.get('kind') });
    load();
  }
  const toggle = async (ev: Ev) => {
    await api('POST', `/admin/events/${ev.id}/window`, { open: !ev.open });
    load();
  };

  return (
    <section className="card">
      <h2>{loyaltyCard.name}</h2>
      <button onClick={() => api<{ url: string }>('GET', `${base}/join-link`).then((r) => setLink(r.url))}>
        Enlace del QR de unirse
      </button>
      {link && <p><code>{link}</code></p>}
      {/* TODO (good first issue): render the QR code here and offer a printable PNG. */}

      <h3>Eventos</h3>
      <ul>
        {events.map((ev) => (
          <li key={ev.id}>
            {ev.date} · {ev.name} · {ev.open ? '🟢 abierta' : '⚪ cerrada'}{' '}
            <button onClick={() => toggle(ev)}>{ev.open ? 'Cerrar ventana' : 'Abrir ventana'}</button>{' '}
            <button onClick={() => api<{ url: string }>('GET', `/admin/events/${ev.id}/tag-link`).then((r) => setLink(r.url))}>
              URL para la etiqueta NFC
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={createEvent}>
        <input name="id" placeholder="id (p.ej. meetup-2027-01)" required pattern="[a-z0-9-]{2,40}" />
        <input name="name" placeholder="Nombre" required />
        <input name="date" type="date" required />
        <select name="kind">
          <option value="attendance">Asistencia</option>
          <option value="activity">Actividad especial</option>
        </select>
        <button>Crear evento</button>
      </form>

      <h3>Premios pendientes</h3>
      {prizes.length === 0 && <p>No hay premios pendientes de entregar.</p>}
      <ul>
        {prizes.map((p) => (
          <li key={`${p.userId}-${p.slot}`}>
            {p.userEmail ?? p.userId} · casilla {p.slot}: <strong>{loyaltyCard.prizes[String(p.slot)]}</strong>{' '}
            {/* Marking it delivered removes the "¡Tienes premio!" notice from the member's app. */}
            <button
              onClick={() =>
                api('POST', '/admin/prizes/deliver', { userId: p.userId, loyaltyCardId: p.loyaltyCardId, slot: p.slot }).then(load)
              }
            >
              Entregado
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
