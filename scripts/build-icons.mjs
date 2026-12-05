// Saca los PNG de public/icons (app instalable, pantalla de inicio del iPhone y notificaciones) del logotipo de
// public/favicon.svg, que es el mismo dibujo que BrandMark.vue. Se lanza a mano cuando cambia el logotipo:
//   node scripts/build-icons.mjs
// Pinta cada icono con Chrome sin ventana (sin dependencias nuevas); si no lo encuentra, ruta en CHROME_PATH.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = join(root, 'public', 'icons');
const logo = readFileSync(join(root, 'public', 'favicon.svg'), 'utf8');

// Fondo de los iconos opacos: el lienzo oscuro de la app (theme-color de index.html y del manifest).
const canvas = '#0a1120';

// Insignia de las notificaciones de Android: solo la silueta en blanco (el sistema la tiñe). El anillo, la A con un hueco
// alrededor del balón y el balón con el pentágono calado.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <mask id="a"><rect width="64" height="64" fill="#fff" /><circle cx="32" cy="37" r="7.2" fill="#000" /></mask>
    <mask id="b"><rect width="64" height="64" fill="#fff" /><path fill="#000" d="M32,34.4 L34.38,36.13 L33.47,38.92 L30.53,38.92 L29.62,36.13 Z" /></mask>
  </defs>
  <circle cx="32" cy="32" r="29" fill="none" stroke="#fff" stroke-width="3.5" />
  <path fill="#fff" mask="url(#a)" d="M16,47.5 L30.2,13 L33.8,13 L48,47.5 L40.3,47.5 L32,27.3 L23.7,47.5 Z" />
  <circle cx="32" cy="37" r="5.6" fill="#fff" mask="url(#b)" />
</svg>`;

// size: lado del PNG; scale: parte del lado que ocupa el logotipo; background: null = transparente.
const icons = [
  { file: 'icon-192.png', size: 192, scale: 1, background: null, svg: logo },
  { file: 'icon-512.png', size: 512, scale: 1, background: null, svg: logo },
  // La zona segura de un icono «maskable» es el círculo central del 80 %: el logotipo, al 76 %, sobre fondo entero.
  { file: 'icon-maskable-512.png', size: 512, scale: 0.76, background: canvas, svg: logo },
  // iOS no admite transparencia y redondea las esquinas.
  { file: 'apple-touch-icon.png', size: 180, scale: 0.83, background: canvas, svg: logo },
  { file: 'badge-96.png', size: 96, scale: 1, background: null, svg: badge },
];

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('No encuentro Chrome: pon su ruta en CHROME_PATH.');
  return found;
}

// Ancho y alto de un PNG, de su cabecera IHDR.
function pngSize(path) {
  const data = readFileSync(path);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

const chrome = findChrome();
const work = mkdtempSync(join(tmpdir(), 'atilen-icons-'));
try {
  for (const icon of icons) {
    const inner = Math.round(icon.size * icon.scale);
    const svgFile = join(work, icon.file.replace('.png', '.svg'));
    const htmlFile = join(work, icon.file.replace('.png', '.html'));
    const pngFile = join(work, icon.file);
    writeFileSync(svgFile, icon.svg);
    writeFileSync(
      htmlFile,
      `<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:transparent}` +
        `div{width:${icon.size}px;height:${icon.size}px;display:grid;place-items:center;background:${icon.background ?? 'transparent'}}` +
        `img{display:block;width:${inner}px;height:${inner}px}</style></head>` +
        `<body><div><img src="${pathToFileURL(svgFile).href}" alt=""></div></body></html>`,
    );
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--default-background-color=00000000',
        `--window-size=${icon.size},${icon.size}`,
        `--screenshot=${pngFile}`,
        pathToFileURL(htmlFile).href,
      ],
      { stdio: 'ignore' },
    );
    const { width, height } = pngSize(pngFile);
    if (width !== icon.size || height !== icon.size) {
      throw new Error(`${icon.file}: ha salido de ${width}×${height} y tenía que ser de ${icon.size}×${icon.size}.`);
    }
    copyFileSync(pngFile, join(iconsDir, icon.file));
    console.log(`public/icons/${icon.file} (${icon.size}×${icon.size})`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
