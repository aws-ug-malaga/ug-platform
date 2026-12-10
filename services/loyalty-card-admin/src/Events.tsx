import { ApiError, api } from '@ug-platform/web-common';
import { useEffect, useState, type FormEvent } from 'react';

export interface Ev {
  id: string;
  name: string;
  date: string;
  kind?: 'attendance' | 'activity';
  /** Opened by hand */
  open: boolean;
  /** Opens and closes on its own (ISO dates) */
  windowStart?: string;
  windowEnd?: string;
}

const EVENT_ERRORS: Record<string, string> = {
  'invalid-event': 'Falta el nombre o la fecha.',
  'invalid-window': 'La hora de cierre tiene que ser después de la de apertura.',
  conflict: 'Ya existe un evento con ese id. Prueba otra vez.',
  'event-not-found': 'Ese evento ya no existe.',
};
const errorText = (e: unknown) =>
  e instanceof ApiError ? (EVENT_ERRORS[e.code] ?? `No se ha podido (${e.code}).`) : 'No se ha podido. Revisa la conexión.';

/** Same rule as the API: open by hand, or inside its schedule. */
export function isOpenNow(ev: Ev, now = Date.now()): boolean {
  if (ev.open) return true;
  if (!ev.windowStart || !ev.windowEnd) return false;
  return now >= Date.parse(ev.windowStart) && now <= Date.parse(ev.windowEnd);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthShort = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1] ?? ''} ${date.slice(0, 4)}`;

/** Web NFC: Chrome on Android writes tags straight from the panel. */
interface NdefWriter {
  write(message: { records: { recordType: 'url'; data: string }[] }): Promise<void>;
}
const ndefWriter = (): NdefWriter | undefined => {
  const Ctor = (window as unknown as { NDEFReader?: new () => NdefWriter }).NDEFReader;
  return Ctor ? new Ctor() : undefined;
};

/**
 * The loyalty card's events. Several can be open at once: each one has its own
 * NFC tag, and a stamp counts once per event. An event opens by hand, or on its
 * own during the hours you schedule.
 */
export function Events({ loyaltyCardId, events, onChanged }: { loyaltyCardId: string; events: Ev[]; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [nfcFor, setNfcFor] = useState<string>();
  const [showPast, setShowPast] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Scheduled events open and close on their own: refresh the labels.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const day = today();
  const upcoming = events.filter((e) => e.date >= day || isOpenNow(e, now)).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((e) => !upcoming.includes(e)).sort((a, b) => b.date.localeCompare(a.date));
  const openCount = events.filter((e) => isOpenNow(e, now)).length;

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const date = String(f.get('date'));
    const from = String(f.get('from') ?? '');
    const to = String(f.get('to') ?? '');
    const scheduled = f.get('scheduled') === 'on' && from && to;
    setBusy('create');
    setError(undefined);
    try {
      await api('POST', `/admin/loyalty-cards/${loyaltyCardId}/events`, {
        name: f.get('name'),
        date,
        kind: f.get('kind'),
        ...(scheduled
          ? { windowStart: new Date(`${date}T${from}`).toISOString(), windowEnd: new Date(`${date}T${to}`).toISOString() }
          : {}),
      });
      form.reset();
      setAdding(false);
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(undefined);
    }
  }

  async function setOpen(ev: Ev, open: boolean) {
    setBusy(ev.id);
    setError(undefined);
    try {
      await api('POST', `/admin/events/${ev.id}/window`, { open });
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(undefined);
    }
  }

  const row = (ev: Ev) => {
    const openNow = isOpenNow(ev, now);
    const scheduled = ev.windowStart && ev.windowEnd;
    const status = openNow ? 'Abierta' : scheduled && Date.parse(ev.windowStart!) > now ? 'Programada' : 'Cerrada';
    return (
      <li key={ev.id} className={openNow ? 'is-open' : ''}>
        <div className="ev-date">
          <strong>{ev.date.slice(8, 10)}</strong>
          <span>{monthShort(ev.date)}</span>
        </div>
        <div className="ev-text">
          <strong>{ev.name}</strong>
          <span className="adm-muted">
            {ev.kind === 'activity' ? 'Actividad especial' : 'Asistencia'}
            {scheduled &&
              ` · se abre sola ${dayMonth(ev.windowStart!)} ${hhmm(ev.windowStart!)}–${hhmm(ev.windowEnd!)}`}
          </span>
        </div>
        <span className={`pill ${openNow ? 'pill-on' : status === 'Programada' ? 'pill-soon' : ''}`}>{status}</span>
        <div className="ev-actions">
          {openNow ? (
            <button className="small danger" disabled={busy === ev.id} onClick={() => setOpen(ev, false)}>
              Cerrar ventana
            </button>
          ) : (
            <button className="small" disabled={busy === ev.id} onClick={() => setOpen(ev, true)}>
              Abrir ahora
            </button>
          )}
          <button
            className={`small ${nfcFor === ev.id ? 'secondary' : 'ghost'}`}
            aria-expanded={nfcFor === ev.id}
            onClick={() => setNfcFor(nfcFor === ev.id ? undefined : ev.id)}
          >
            NFC
          </button>
        </div>
        {nfcFor === ev.id && <NfcTag ev={ev} openNow={openNow} />}
      </li>
    );
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>
          Eventos
          {openCount > 0 && <span className="pill pill-on ev-count">{openCount} abiert{openCount === 1 ? 'o' : 'os'}</span>}
        </h3>
        <button
          className="small"
          onClick={() => {
            setAdding((v) => !v);
            setError(undefined);
          }}
        >
          {adding ? 'Cancelar' : '+ Evento'}
        </button>
      </div>

      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}

      {adding && <NewEvent onSubmit={create} busy={busy === 'create'} />}

      {events.length === 0 && !adding && <p className="adm-muted">Todavía no hay eventos.</p>}
      {upcoming.length > 0 && <ul className="events">{upcoming.map(row)}</ul>}
      {past.length > 0 && (
        <>
          <button className="small ghost ev-past-toggle" onClick={() => setShowPast((v) => !v)}>
            {showPast ? 'Ocultar pasados' : `Ver pasados (${past.length})`}
          </button>
          {showPast && <ul className="events is-past">{past.map(row)}</ul>}
        </>
      )}
    </section>
  );
}

function NewEvent({ onSubmit, busy }: { onSubmit: (e: FormEvent<HTMLFormElement>) => void; busy: boolean }) {
  const [scheduled, setScheduled] = useState(true);
  return (
    <form className="adm-event-form" onSubmit={onSubmit}>
      <div className="fields">
        <label>
          Nombre
          <input name="name" placeholder="Meetup de enero" required maxLength={80} />
        </label>
        <label>
          Fecha
          <input name="date" type="date" required defaultValue={today()} />
        </label>
        <label>
          Tipo
          <select name="kind">
            <option value="attendance">Asistencia</option>
            <option value="activity">Actividad especial</option>
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" name="scheduled" checked={scheduled} onChange={(e) => setScheduled(e.target.checked)} />
        Que se abra y se cierre sola
      </label>
      {scheduled && (
        <div className="fields">
          <label>
            Abre a las
            <input name="from" type="time" defaultValue="18:30" required />
          </label>
          <label>
            Cierra a las
            <input name="to" type="time" defaultValue="22:00" required />
          </label>
        </div>
      )}
      <p className="adm-muted">
        {scheduled
          ? 'Fuera de ese horario la etiqueta NFC no da sellos. Puedes abrirla o cerrarla a mano cuando quieras.'
          : 'Ábrela a mano cuando empiece el evento y ciérrala al acabar.'}
      </p>
      <button disabled={busy}>{busy ? 'Creando…' : 'Crear evento'}</button>
    </form>
  );
}

/** The URL to write on the event's NFC tags, and writing it from the phone when the browser can. */
function NfcTag({ ev, openNow }: { ev: Ev; openNow: boolean }) {
  const [url, setUrl] = useState<string>();
  const [state, setState] = useState<'idle' | 'waiting' | 'done' | 'copied' | 'error'>('idle');
  const [message, setMessage] = useState<string>();
  const canWrite = typeof window !== 'undefined' && 'NDEFReader' in window;

  useEffect(() => {
    api<{ url: string }>('GET', `/admin/events/${ev.id}/tag-link`)
      .then((r) => setUrl(r.url))
      .catch((e) => setMessage(errorText(e)));
  }, [ev.id]);

  async function write() {
    const writer = ndefWriter();
    if (!writer || !url) return;
    setState('waiting');
    setMessage(undefined);
    try {
      await writer.write({ records: [{ recordType: 'url', data: url }] });
      setState('done');
    } catch (e) {
      setState('error');
      setMessage((e as Error).name === 'NotAllowedError' ? 'Has denegado el permiso de NFC.' : 'No se ha podido escribir la etiqueta.');
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      /* the URL is on screen to copy by hand */
    }
  }

  return (
    <div className="nfc-box">
      <span className="adm-kicker">Etiqueta NFC · {ev.name}</span>
      <p className="adm-muted">
        Quien acerque el móvil a la etiqueta abre la app y recibe el sello, si la ventana está abierta
        {openNow ? ' (ahora lo está)' : ' (ahora está cerrada)'}. Puedes usar varias etiquetas con la misma URL.
      </p>
      {url ? <code>{url}</code> : <p className="adm-muted">{message ?? 'Cargando…'}</p>}
      {url && (
        <div className="row">
          {canWrite && (
            <button className="small" disabled={state === 'waiting'} onClick={write}>
              {state === 'waiting' ? 'Acerca la etiqueta…' : 'Escribir en una etiqueta'}
            </button>
          )}
          <button className="small secondary" onClick={copy}>
            {state === 'copied' ? '¡Copiado!' : 'Copiar URL'}
          </button>
          <a className="adm-link" href={url} target="_blank" rel="noreferrer">
            Probar
          </a>
        </div>
      )}
      {state === 'done' && <p className="adm-ok">Etiqueta escrita. Escribe otra si quieres más de una.</p>}
      {state === 'error' && message && <p className="adm-error">{message}</p>}
      {!canWrite && url && (
        <p className="adm-muted nfc-help">
          Para escribirla desde aquí abre el panel en Chrome para Android. Desde un iPhone, copia la URL y escríbela con
          una app como NFC Tools (Escribir → Añadir registro → URL). Sirve cualquier etiqueta NTAG213/215/216.
        </p>
      )}
    </div>
  );
}
