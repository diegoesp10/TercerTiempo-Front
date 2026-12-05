// Informe del tamaño del build para el resumen del CI: los JS y CSS de dist/assets, del más pesado al más ligero, con
// lo que ocupan sin comprimir y en el .gz que genera el build (lo que de verdad se descarga, porque el Nginx los sirve
// tal cual). Sirve para ver de un vistazo si un cambio engorda la carga. Sale en Markdown por la salida estándar; el CI
// lo añade a $GITHUB_STEP_SUMMARY. Sin dependencias: solo Node. Uso: node scripts/bundle-report.mjs [dist] [filas]
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const filas = Number(process.argv[3] ?? 15);
const assets = join(dist, 'assets');

if (!existsSync(assets)) {
  console.error(`No hay ${assets}: ejecuta antes el build.`);
  process.exit(1);
}

const kb = (bytes) => `${(bytes / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} kB`;

const archivos = readdirSync(assets)
  .filter((nombre) => /\.(?:js|css)$/.test(nombre))
  .map((nombre) => {
    const ruta = join(assets, nombre);
    const tamano = statSync(ruta).size;
    // El build no escribe .gz de lo que no llega a 1 KB: ahí cuenta el tamaño tal cual.
    const gz = existsSync(`${ruta}.gz`) ? statSync(`${ruta}.gz`).size : tamano;
    return { nombre, tamano, gz };
  })
  .sort((a, b) => b.gz - a.gz);

const suma = (lista, campo) => lista.reduce((total, archivo) => total + archivo[campo], 0);
const js = archivos.filter((archivo) => archivo.nombre.endsWith('.js'));
const css = archivos.filter((archivo) => archivo.nombre.endsWith('.css'));

const lineas = [
  '### Tamaño del build',
  '',
  `JS: ${js.length} archivos, ${kb(suma(js, 'tamano'))} (${kb(suma(js, 'gz'))} en gzip). ` +
    `CSS: ${css.length} archivos, ${kb(suma(css, 'tamano'))} (${kb(suma(css, 'gz'))} en gzip).`,
  '',
  '| Archivo | Sin comprimir | gzip |',
  '|---|---:|---:|',
  ...archivos.slice(0, filas).map((archivo) => `| \`${archivo.nombre}\` | ${kb(archivo.tamano)} | ${kb(archivo.gz)} |`),
];
if (archivos.length > filas) lineas.push('', `Y ${archivos.length - filas} archivos más, más pequeños.`);

console.log(lineas.join('\n'));
