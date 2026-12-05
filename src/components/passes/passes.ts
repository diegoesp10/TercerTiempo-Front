import { ref } from 'vue';
import { confirmDialog } from '@/composables/useConfirm';
import type {
  ClubPayoutStatus,
  MatchDto,
  MatchPassDto,
  MatchPassRequestStatus,
  MatchPassStatus,
  MyPendingPassDto,
  PassPreviewDto,
  PassRecipientKind,
  PassTransactionKind,
  PayoutAccountDto,
  PayoutAccountStatus,
} from '@/types/api';
import { formatMoney, type Tone } from '@/utils/format';

/** «Local - Visitante». */
export const fixture = (match: MatchDto) => `${match.homeTeam.name} - ${match.awayTeam.name}`;

/** Icono de la cuenta a la que se manda un pase: los mismos que en el buscador de la cabecera. */
export const recipientKindIcon: Record<PassRecipientKind, string> = {
  Club: 'house',
  Coach: 'clipboard-user',
  Player: 'user',
};

/** De dónde viene un pase por canjear: «De tu solicitud» o quién se lo mandó (el técnico, con su club, o el club). */
export const pendingPassOrigin = (pass: MyPendingPassDto) =>
  pass.fromRequest ? 'De tu solicitud' : `Te lo mandó ${pass.sentByCoach ? `${pass.sentByCoach} (${pass.clubName})` : pass.clubName}`;

// Sin tildes, mayúsculas, puntos ni espacios: «C.D. Vallobín» y «CD Vallobín» son el mismo nombre.
const bareName = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Quién da un pase, en la página de canje: el técnico que se lo mandó a esta cuenta, con su club (como en «Por canjear»);
 * si no, el club y, solo si se llama distinto, el equipo: «CD Vallobín (CD Vallobín B)», nunca «CD Vallobín (CD Vallobín)».
 */
export function passGiver(pass: PassPreviewDto) {
  if (pass.sentByCoach) return `${pass.sentByCoach} (${pass.clubName})`;
  return bareName(pass.teamName) === bareName(pass.clubName) ? pass.clubName : `${pass.clubName} (${pass.teamName})`;
}

/** Estado de un pase: sin canjear en azul, canjeado en verde; caducado o revocado, en gris (ya no abre nada nuevo). */
export const passStatusTone: Record<MatchPassStatus, Tone> = {
  Pending: 'blue',
  Redeemed: 'green',
  Revoked: 'slate',
  Expired: 'slate',
};

export const passRequestTone: Record<MatchPassRequestStatus, Tone> = {
  Pending: 'amber',
  Approved: 'green',
  Rejected: 'red',
  Cancelled: 'slate',
};

/**
 * Si se puede revocar: lo dice la API (`canRevoke`, solo quien sigue llevando la plantilla) y nunca uno ya canjeado,
 * aunque fuera gratis: quien lo canjeó conserva lo que abre.
 */
export const revocable = (pass: MatchPassDto) => pass.canRevoke && pass.status !== 'Redeemed';

/**
 * Pregunta antes de revocar un pase, que siempre sigue sin canjear: el código deja de valer y, si se mandó a una cuenta,
 * esa cuenta lo ve como retirado en «Mis pases».
 */
export const confirmRevoke = (pass: MatchPassDto) =>
  confirmDialog({
    title: 'Revocar el pase',
    message: `${
      pass.forAccount ? `El código dejará de valer: ${pass.forAccount} lo verá como retirado en «Mis pases».` : 'El código dejará de valer y nadie podrá canjearlo.'
    } Solo se puede revocar mientras nadie lo haya canjeado: uno canjeado, aunque sea gratis, ya es de quien lo canjeó.`,
    confirmLabel: 'Revocar',
    danger: true,
  });

/**
 * Tablas de pases («Mis pases» y «Pases del club») dentro de un FitBox con la clase de `passTable.box` y los pasos de
 * `passTableSteps`: en ancho, tabla; apretada, menos relleno y letra pequeña; si ni así cabe, cada fila es un bloque con
 * sus datos uno debajo de otro y el orden se elige en «Ordenar por» (no hay cabeceras que pulsar). Nunca se desplaza de
 * lado: la caja recorta el píxel de redondeo que FitBox da por bueno.
 */
export const passTableSteps = [[], ['tight'], ['stacked']] as const;
export const passTable = {
  box: 'group/passes overflow-x-hidden data-[stacked]:overflow-x-auto',
  picker: 'hidden border-b border-slate-100 pb-2 group-data-[stacked]/passes:flex',
  table: 'min-w-full text-sm group-data-[stacked]/passes:block group-data-[tight]/passes:text-xs',
  head: 'text-xs text-slate-500 group-data-[stacked]/passes:hidden',
  th: 'px-2 py-2 text-left first:pl-0 last:pr-0 group-data-[tight]/passes:px-1',
  body: 'divide-y divide-slate-100 group-data-[stacked]/passes:block',
  row: 'align-top group-data-[stacked]/passes:block group-data-[stacked]/passes:py-3',
  td: 'px-2 py-2 first:pl-0 last:pr-0 group-data-[tight]/passes:px-1 group-data-[stacked]/passes:block group-data-[stacked]/passes:px-0 group-data-[stacked]/passes:py-0.5',
  // El partido tiene un mínimo (como el nombre en el acta interna): antes que partirlo en cuatro renglones, a bloques.
  match: 'min-w-[10rem] group-data-[tight]/passes:min-w-[8rem] group-data-[stacked]/passes:min-w-0',
  actions: 'whitespace-nowrap text-right group-data-[stacked]/passes:pt-2',
  // Rótulo de cada dato cuando la fila va en bloque (en la tabla lo dice la cabecera).
  label: 'hidden text-xs text-slate-500 group-data-[stacked]/passes:inline',
} as const;

/** Copiar al portapapeles un código o un enlace: `copied` dice cuál se acaba de copiar (2,5 s) para el «Copiado ✓». */
export function useCopy() {
  const copied = ref<string | null>(null);
  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied.value = key;
      setTimeout(() => {
        if (copied.value === key) copied.value = null;
      }, 2500);
    } catch {
      /* sin portapapeles: el texto queda visible para copiarlo a mano */
    }
  }
  return { copied, copy };
}

export const payoutStatusLabels: Record<ClubPayoutStatus, string> = {
  Requested: 'Pedido',
  InTransit: 'De camino',
  Paid: 'En el banco',
  Failed: 'Devuelto al saldo',
};

export const payoutStatusTone: Record<ClubPayoutStatus, Tone> = {
  Requested: 'slate',
  InTransit: 'blue',
  Paid: 'green',
  Failed: 'red',
};

export const payoutAccountLabels: Record<PayoutAccountStatus, string> = {
  Pending: 'En revisión',
  Active: 'Activa',
  Restricted: 'Faltan datos',
};

export const payoutAccountTone: Record<PayoutAccountStatus, Tone> = {
  Pending: 'amber',
  Active: 'green',
  Restricted: 'red',
};

export const movementKindLabels: Record<PassTransactionKind, string> = {
  Sale: 'Venta',
  Payout: 'Cobro',
  PayoutReturned: 'Cobro devuelto',
};

export const movementKindTone: Record<PassTransactionKind, Tone> = {
  Sale: 'green',
  Payout: 'blue',
  PayoutReturned: 'amber',
};

/**
 * Por qué el club solo puede dar pases gratis ahora mismo: sin su cuenta de cobro activa, la pasarela no tendría adónde
 * mandarle su parte. null si la cuenta está activa y puede poner precio.
 */
export function freeOnlyReason(account: PayoutAccountDto | null): string | null {
  if (!account) return 'Para poner precio a los pases, da de alta la cuenta de cobro del club. Mientras tanto, los pases que deis solo pueden ser gratis.';
  if (account.status === 'Pending') return 'La pasarela de pagos aún está revisando la cuenta de cobro del club: hasta que la active, los pases que deis solo pueden ser gratis.';
  if (account.status === 'Restricted') return 'La pasarela de pagos necesita más datos de la cuenta de cobro del club: hasta completarlos, los pases que deis solo pueden ser gratis.';
  return null;
}

/** «la cuenta •••• 0000»: de la cuenta bancaria solo se ven los últimos cuatro dígitos. */
export const bankAccount = (last4: string | null) => (last4 ? `la cuenta •••• ${last4}` : 'la cuenta del club');

/** Importe con signo para el libro de movimientos: «+6,00 €», «−24,00 €». */
export const signedMoney = (cents: number, currency = 'EUR') =>
  `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${formatMoney(Math.abs(cents), currency)}`;

/** Pasarela de una venta o un cobro para el administrador; la de pruebas, en claro. */
export const providerLabel = (provider: string | null) =>
  !provider ? '—' : provider === 'fake' ? 'Simulada' : provider.charAt(0).toUpperCase() + provider.slice(1);

/** Enlace para canjear un pase dentro de la app: /pase/CÓDIGO (pide entrar con una cuenta). */
export const passLink = (code: string) => `${window.location.origin}/pase/${code}`;

/** Céntimos a euros para un campo de texto: 1250 → «12,50», 0 → «0». */
export const centsToEuros = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');

/** Lo que se escribe en un campo de precio («12», «12,5», «12.50») a céntimos; null si no es un importe válido. */
export function eurosToCents(text: string): number | null {
  const value = text.trim().replace(',', '.');
  if (value === '') return 0;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents <= 100_000 ? cents : null;
}
