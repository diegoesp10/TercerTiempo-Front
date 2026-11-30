import type { ClubPayoutStatus, PassTransactionKind, PayoutAccountDto, PayoutAccountStatus } from '@/types/api';
import { formatMoney, type Tone } from '@/utils/format';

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
