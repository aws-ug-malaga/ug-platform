import { useAuthenticator } from '@aws-amplify/ui-react';
import { ApiError, api, config } from '@ug-platform/web-common';
import { useEffect, useState, type FormEvent } from 'react';

interface LoyaltyCard { id: string; name: string; year: number; slots: number; prizes: Record<string, string> }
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

  const load = () =>
    api<{ loyaltyCards: LoyaltyCard[] }>('GET', '/admin/loyalty-cards')
      .then((r) => setLoyaltyCards(r.loyaltyCards))
      .catch((e: ApiError) => setError(e.code));
  useEffect(() => void load(), []);

  async function createLoyaltyCard(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const year = Number(f.get('year'));
    // Prize names stay in DynamoDB, visible only here.
    const prizes = Object.fromEntries(
      config().group.loyaltyCard.prizeSlots.map((s) => [String(s), String(f.get(`prize-${s}`) ?? '')]),
    );
    // Optional per-loyalty-card design (file names in the group's assets/). Empty = group default.
    const file = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    await api('POST', '/admin/loyalty-cards', {
      id: f.get('id'),
      name: f.get('name'),
      year,
      kind: f.get('kind'),
      prizes,
      stampImage: file('stampImage'),
      coverImage: file('coverImage'),
      interiorImage: file('interiorImage'),
    });
    await load();
  }

  if (error === 'organizers-only') return <p className="notice">Tu usuario no está en el grupo "organizers".</p>;
  return (
    <>
      <h1>Admin · {config().group.name}</h1>
      <section className="card">
        <h2>Loyalty cards</h2>
        <ul>
          {loyaltyCards?.map((p) => (
            <li key={p.id}>
              <button onClick={() => setSelected(p)}>{p.name}</button> ({p.year})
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
          {config().group.loyaltyCard.prizeSlots.map((s) => (
            <input key={s} name={`prize-${s}`} placeholder={`Premio casilla ${s}`} required />
          ))}
          <input name="stampImage" placeholder="Espeto (p.ej. espeto_2028.png)" />
          <input name="coverImage" placeholder="Exterior (p.ej. cartilla_2028_exterior.png)" />
          <input name="interiorImage" placeholder="Interior (p.ej. cartilla_2028_interior.png)" />
          <button>Crear loyalty card</button>
        </form>
      </section>
      {selected && <LoyaltyCardDetail loyaltyCard={selected} />}
      <button onClick={signOut}>Salir</button>
    </>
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
