/**
 * Datos del titular de Tercer Tiempo que aparecen en la política de privacidad y en las condiciones de uso.
 * Los valores entre corchetes son marcadores: hay que rellenarlos con los datos reales (sociedad o persona física,
 * NIF, domicilio y correos) antes de abrir el servicio al público.
 */
export const legalEntity = {
  name: '[Nombre o razón social del titular]',
  nif: '[NIF]',
  address: '[Domicilio completo]',
  /** Correo de contacto general y para el ejercicio de derechos. */
  email: 'diegoespinarodriguez@gmail.com',
  /** Proveedor de alojamiento (encargado del tratamiento). */
  hosting: '[Proveedor de alojamiento, p. ej. Hetzner Online GmbH (Alemania)]',
  /** Pasarela de pago de los vídeos (encargado del tratamiento). */
  payments: '[Pasarela de pago, p. ej. Stripe Payments Europe, Ltd.]',
  /** Almacenamiento de los archivos de vídeo (encargado del tratamiento), con el bucket en la jurisdicción de la UE. */
  videoStorage: 'Cloudflare, Inc. (servicio R2), con los archivos guardados en la Unión Europea',
  /** Envío de los correos de la cuenta, como el enlace para poner una contraseña nueva (encargado del tratamiento). */
  mailer: '[Proveedor de envío de correo, p. ej. Brevo (Sendinblue SAS, Francia)]',
};

/** Fecha de la última versión de los textos legales. */
export const legalVersion = '3 de diciembre de 2026';

/** Fuentes públicas de datos deportivos que usa la plataforma, con atribución. */
export const dataSources = [
  { name: 'FútbolAsturiano, diario independiente digital del fútbol asturiano (futbolasturiano.es)', url: 'https://www.futbolasturiano.es', what: 'calendarios, resultados, clasificaciones, plantillas publicadas y escudos de los equipos, con su autorización; de sus crónicas de los partidos solo se lee si cuentan que un jugador se lesionó' },
  { name: 'asturfutbol.es (Real Federación de Fútbol del Principado de Asturias)', url: 'https://www.asturfutbol.es', what: 'actas oficiales de los partidos (alineaciones, sustituciones, goles, tarjetas y árbitros) y sanciones del comité de competición a jugadores y cuerpos técnicos' },
];
