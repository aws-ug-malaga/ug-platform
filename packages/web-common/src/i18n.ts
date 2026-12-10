import { config } from './config.js';

/**
 * Tiny translation table. {stamp} and {stamps} are replaced with the group's
 * own word (Málaga: espeto / espetos). Add a language by adding a key.
 */
const strings = {
  es: {
    myLoyaltyCards: 'Mis loyalty cards',
    noLoyaltyCards: 'Aún no tienes loyalty card. Escanea el QR de unirse en un evento.',
    joined: '¡Ya estás dentro de la loyalty card!',
    claimed: '¡Nuevo {stamp}!',
    prize: '¡Tienes premio! Pásate por la mesa de organización.',
    'invalid-token': 'Este enlace no es válido.',
    'join-link-expired': 'Este QR ha caducado. Pide el nuevo a la organización.',
    'loyalty-card-not-active': 'Esta loyalty card no está activa.',
    'window-closed': 'Este {stamp} no está activo ahora.',
    'join-first': 'Únete primero a la loyalty card con su QR.',
    'already-claimed': 'Ya tienes este {stamp}.',
    'try-again': 'Inténtalo otra vez.',
    internal: 'Algo ha fallado. Inténtalo en un momento.',
    signOut: 'Salir',
    deleteAccount: 'Borrar mi cuenta y mis datos',
    open: 'Abrir',
    close: 'Cerrar',
    flip: 'Dar la vuelta',
    reset: 'Recolocar',
    hint3d: 'Toca para abrirla. Arrastra para girarla.',
    allLoyaltyCards: 'Todas mis loyalty cards',
    previous: 'Anterior',
    next: 'Siguiente',
    menu: 'Menú',
    signedInAs: 'Has entrado como',
    deleteConfirm: 'Se borrarán tu cuenta, tus loyalty cards y tus {stamps}. No se puede deshacer.',
    deleteYes: 'Sí, borrar todo',
    cancel: 'Cancelar',
  },
  en: {
    myLoyaltyCards: 'My loyalty cards',
    noLoyaltyCards: 'No loyalty card yet. Scan the join QR code at an event.',
    joined: "You're in!",
    claimed: 'New {stamp}!',
    prize: 'You won a prize! Visit the organisers’ table.',
    'invalid-token': 'This link is not valid.',
    'join-link-expired': 'This QR code has expired. Ask the organisers for the new one.',
    'loyalty-card-not-active': 'This loyalty card is not active.',
    'window-closed': 'This {stamp} is not active right now.',
    'join-first': 'Join the loyalty card with its QR code first.',
    'already-claimed': 'You already have this {stamp}.',
    'try-again': 'Please try again.',
    internal: 'Something went wrong. Try again in a moment.',
    signOut: 'Sign out',
    deleteAccount: 'Delete my account and data',
    open: 'Open',
    close: 'Close',
    flip: 'Turn over',
    reset: 'Reset',
    hint3d: 'Tap to open it. Drag to turn it.',
    allLoyaltyCards: 'All my loyalty cards',
    previous: 'Previous',
    next: 'Next',
    menu: 'Menu',
    signedInAs: 'Signed in as',
    deleteConfirm: 'Your account, loyalty cards and {stamps} will be deleted. This cannot be undone.',
    deleteYes: 'Yes, delete everything',
    cancel: 'Cancel',
  },
} as const;

export type StringKey = keyof (typeof strings)['es'];

export function t(key: string): string {
  const { locale, stamp } = config().group;
  const table = strings[locale] as Record<string, string>;
  return (table[key] ?? table.internal ?? key)
    .replaceAll('{stamps}', stamp.plural)
    .replaceAll('{stamp}', stamp.singular);
}
