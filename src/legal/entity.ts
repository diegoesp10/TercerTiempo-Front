/**
 * Datos del titular de Atilen que aparecen en la política de privacidad y en las condiciones de uso.
 * Los valores entre corchetes son marcadores: hay que rellenarlos con los datos reales (sociedad o persona física,
 * NIF y domicilio) antes de abrir el servicio al público.
 */
export const legalEntity = {
  name: '[Nombre o razón social del titular]',
  nif: '[NIF]',
  address: '[Domicilio completo]',
  /** Correo de contacto general (condiciones de uso e invitaciones a la beta). */
  email: 'info@atilen.com',
  /** Correo para las cuestiones de datos personales y el ejercicio de derechos. */
  privacyEmail: 'privacidad@atilen.com',
  /** Correo de ayuda a los usuarios, también para pedir la baja. */
  supportEmail: 'soporte@atilen.com',
  /** Proveedor de alojamiento (encargado del tratamiento). */
  hosting: '[Proveedor de alojamiento, p. ej. Hetzner Online GmbH (Alemania)]',
  /** Pasarela de pago de los vídeos (encargado del tratamiento). */
  payments: '[Pasarela de pago, p. ej. Stripe Payments Europe, Ltd.]',
  /** Almacenamiento de los archivos de vídeo (encargado del tratamiento), con el bucket en la jurisdicción de la UE. */
  videoStorage: 'Cloudflare, Inc. (servicio R2), con los archivos guardados en la Unión Europea',
  /**
   * Envío de los correos de la cuenta, como el enlace para poner una contraseña nueva, y buzón de los correos de contacto
   * (encargado del tratamiento): Zoho Mail, en su centro de datos de la UE (zoho.eu).
   */
  mailer: 'Zoho Corporation B.V. (Países Bajos, servicio Zoho Mail), con los correos guardados en la Unión Europea',
};

/** Fecha de la última versión de los textos legales. */
export const legalVersion = '5 de diciembre de 2026';

/** Fuentes públicas de datos deportivos que usa la plataforma, con atribución. */
export const dataSources = [
  { name: 'FútbolAsturiano, diario independiente digital del fútbol asturiano (futbolasturiano.es)', url: 'https://www.futbolasturiano.es', what: 'calendarios, resultados, clasificaciones, plantillas publicadas y escudos de los equipos, con su autorización; de sus crónicas de los partidos solo se lee si cuentan que un jugador se lesionó' },
  { name: 'asturfutbol.es (Real Federación de Fútbol del Principado de Asturias)', url: 'https://www.asturfutbol.es', what: 'actas oficiales de los partidos (alineaciones, sustituciones, goles, tarjetas y árbitros) y sanciones del comité de competición a jugadores y cuerpos técnicos' },
];
