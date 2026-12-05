import type { BillingInterval, ClubLicenseDto, ClubStorageDto, LicenseHolder, LicensePriceDto, LicensingCatalogDto } from '@/types/api';
import { individualLicenseLabels, staffCountLabel, storagePacksLabel } from '@/utils/format';

/**
 * Textos y cálculos de las licencias. La licencia de club cubre el primer equipo y todos sus filiales: el club gestiona
 * taquilla, pases y nombramientos y consulta sus plantillas, que lleva su cuerpo técnico (desde el 30-11-2026). Los
 * técnicos con cuenta van aparte: cada licencia de técnico es una plaza de la bolsa del club, que la reparte entre sus
 * equipos. Los precios vienen de la API. El espacio de vídeo también es del club: la licencia incluye unos GB para todos
 * sus equipos y se amplía por bloques (desde el 02-12-2026).
 */
export const clubFeatures = [
  'Primer equipo y todos sus filiales con una sola licencia',
  'Taquilla de los partidos en casa, en directo desde el móvil y con enlace para la puerta: asistentes, entradas y recaudación, para exportar',
  'Agenda de todo el club: entrenamientos y partidos de todos los equipos en un calendario',
  'Pases por partido para quien no es de la plantilla',
  'El club lo consulta todo: agenda, convocatorias, actas internas, lesiones y vídeos',
  'Previa de cada partido y comparador de jugadores',
  'Plantilla entera, sin límite de jugadores, con cuentas para ellos',
  'Acta en papel para imprimir',
];

export const staffFeatures = [
  'Llevan la plantilla: fichas, agenda, entrenamientos, convocatorias, actas internas, lesiones y vídeos',
  'Cada técnico con su propia cuenta y su acceso',
  'Para cualquier equipo del club: la bolsa se reparte como quieras',
  'Entrenador, segundo, delegado, fisio, analista…',
  'Añade técnicos cuando quieras: se cobra la parte que queda del periodo',
];

export const priceOf = (price: LicensePriceDto, interval: BillingInterval) =>
  interval === 'Yearly' ? price.yearlyPriceCents : price.monthlyPriceCents;

/** Lo que cuesta cada periodo: la licencia de club más sus técnicos y sus ampliaciones de espacio. */
export const subscriptionPrice = (catalog: LicensingCatalogDto, interval: BillingInterval, staffSeats: number, storagePacks = 0) =>
  priceOf(catalog.club, interval) + staffSeats * priceOf(catalog.staffSeat, interval) + storagePacks * priceOf(catalog.storagePack, interval);

/** Meses que regala el pago anual frente a pagar doce mensualidades (redondeado). */
export const freeMonths = (price: LicensePriceDto) =>
  price.monthlyPriceCents > 0 ? Math.round((price.monthlyPriceCents * 12 - price.yearlyPriceCents) / price.monthlyPriceCents) : 0;

/** «Solo club», «Club + 3 técnicos» o «Club + 3 técnicos + 2 ampliaciones de espacio». */
export const subscriptionLabel = (staffSeats: number, storagePacks = 0) => {
  const base = staffSeats > 0 ? `Club + ${staffCountLabel(staffSeats)}` : storagePacks > 0 ? 'Club' : 'Solo club';
  return storagePacks > 0 ? `${base} + ${storagePacksLabel(storagePacks)}` : base;
};

/** GB de vídeo con unas ampliaciones: los que incluye la licencia más los de cada ampliación. */
export const storageGb = (catalog: Pick<LicensingCatalogDto, 'includedStorageGb' | 'storagePackGb'>, storagePacks: number) =>
  catalog.includedStorageGb + storagePacks * catalog.storagePackGb;

/**
 * Nivel de aviso del espacio de vídeo, el mismo que usa la API para avisar al club en la campanita: 95 o 80 si los vídeos
 * han pasado de ese porcentaje del espacio, 0 si no.
 */
export const storageLevel = (storage: Pick<ClubStorageDto, 'usedBytes' | 'limitBytes'>): 0 | 80 | 95 => {
  if (storage.limitBytes <= 0) return storage.usedBytes > 0 ? 95 : 0;
  const percent = (storage.usedBytes * 100) / storage.limitBytes;
  return percent >= 95 ? 95 : percent >= 80 ? 80 : 0;
};

/** Ampliaciones que hacen falta para que quepan los vídeos que ya hay: no se puede bajar de ahí sin borrar alguno. */
export const storagePacksNeeded = (storage: ClubStorageDto) =>
  Math.max(0, Math.ceil((storage.usedBytes - storage.includedGb * 1e9) / (storage.packGb * 1e9)));

/** Qué se paga: la de club con sus técnicos y sus ampliaciones de espacio, o la individual de un jugador o un entrenador. */
export const planLabel = (holder: LicenseHolder, staffSeats: number, storagePacks = 0) =>
  holder === 'Club' ? subscriptionLabel(staffSeats, storagePacks) : individualLicenseLabels[holder];

/** Suscripción en marcha: se renueva sola y el club tiene acceso. */
export const isSubscribed = (license: ClubLicenseDto) => license.autoRenew && license.contracted && license.status !== 'Expired';

/** Mientras queda prueba o periodo pagado, contratar no cobra nada hoy: el primer cobro llega al día siguiente. */
export const firstChargeOn = (license: Pick<ClubLicenseDto, 'status' | 'validUntil'>) => {
  if (license.status === 'Expired') return new Date().toISOString().slice(0, 10);
  const next = new Date(`${license.validUntil}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
};

/**
 * Parte proporcional de lo que se añade a mitad de periodo (técnicos o ampliaciones de espacio) hasta el final del periodo
 * pagado, contando hoy (la misma cuenta que hace la API). Durante la prueba no se cobra nada: entra en el primer cobro.
 */
export const addOnProration = (license: ClubLicenseDto, added: number, unitPriceCents: number) => {
  if (added <= 0 || !license.paidUntil || !license.interval) return 0;
  const day = 86_400_000;
  const paid = Date.parse(`${license.paidUntil}T00:00:00Z`);
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  if (paid < today) return 0;
  const start = new Date(paid);
  start.setUTCMonth(start.getUTCMonth() - (license.interval === 'Yearly' ? 12 : 1));
  const periodDays = Math.round((paid - start.getTime()) / day);
  const remaining = Math.min(Math.round((paid - today) / day) + 1, periodDays);
  return Math.round((added * unitPriceCents * remaining) / periodDays);
};
