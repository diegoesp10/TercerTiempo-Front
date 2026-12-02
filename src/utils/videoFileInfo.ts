// Lee en el navegador lo que hace falta para saber si un vídeo se puede subir, sin mandarlo a ningún sitio: el contenedor
// por su firma (no por la extensión), y del MP4 el códec, la resolución, los fotogramas por segundo y la duración, que
// van en su caja «moov» (al principio o al final del archivo: se salta de caja en caja leyendo solo sus cabeceras, así que
// un partido de 6 GB se lee en milisegundos). Lo que el MP4 no dice, o un WebM, se completa con lo que el propio
// navegador saca al cargar los metadatos en un <video>, que además dice si lo sabe reproducir.

export type VideoContainer = 'mp4' | 'mov' | 'webm' | 'matroska' | 'other';
export type VideoCodec = 'h264' | 'hevc' | 'av1' | 'vp9' | 'vp8' | 'mpeg4' | 'prores' | 'other';

export interface VideoFileInfo {
  container: VideoContainer;
  codec: VideoCodec | null;
  /** Código del códec tal cual viene en el archivo (avc1, hvc1…), por si no es uno conocido. */
  codecTag: string | null;
  width: number | null;
  height: number | null;
  frameRate: number | null;
  durationSeconds: number | null;
  /** El navegador ha podido leer la imagen (no solo el sonido): lo sabe reproducir. */
  playable: boolean;
}

const MAX_MOOV_BYTES = 96 * 1024 * 1024;

const codecByTag: Record<string, VideoCodec> = {
  avc1: 'h264', avc2: 'h264', avc3: 'h264', avc4: 'h264',
  hvc1: 'hevc', hev1: 'hevc', dvh1: 'hevc', dvhe: 'hevc',
  av01: 'av1', vp09: 'vp9', vp08: 'vp8', mp4v: 'mpeg4',
  apch: 'prores', apcn: 'prores', apcs: 'prores', apco: 'prores', ap4h: 'prores', ap4x: 'prores',
};

const ascii = (view: DataView, offset: number, length = 4) =>
  String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)));

const read = async (file: Blob, start: number, end: number) => new DataView(await file.slice(start, end).arrayBuffer());

async function sniffContainer(file: Blob): Promise<VideoContainer> {
  if (file.size < 12) return 'other';
  const head = await read(file, 0, Math.min(file.size, 64));
  if (head.getUint32(0) === 0x1a45dfa3) {
    const text = ascii(head, 0, head.byteLength);
    return text.includes('webm') ? 'webm' : 'matroska';
  }
  if (ascii(head, 4) === 'ftyp') return ascii(head, 8) === 'qt  ' ? 'mov' : 'mp4';
  // MOV antiguos sin ftyp: empiezan directamente por moov, mdat, wide o free.
  if (['moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(head, 4))) return 'mov';
  return 'other';
}

// Busca la caja moov saltando entre las de primer nivel (ftyp, mdat, moov, free…) leyendo solo sus cabeceras.
async function readMoov(file: Blob): Promise<DataView | null> {
  let offset = 0;
  for (let guard = 0; offset + 8 <= file.size && guard < 4096; guard += 1) {
    const header = await read(file, offset, Math.min(file.size, offset + 16));
    let size = header.getUint32(0);
    const type = ascii(header, 4);
    let headerSize = 8;
    if (size === 1) {
      if (header.byteLength < 16) return null;
      size = Number(header.getBigUint64(8));
      headerSize = 16;
    } else if (size === 0) {
      size = file.size - offset;
    }
    if (size < headerSize) return null;
    if (type === 'moov') {
      if (size > MAX_MOOV_BYTES) return null;
      return read(file, offset + headerSize, Math.min(file.size, offset + size));
    }
    offset += size;
  }
  return null;
}

// Recorre las cajas hijas de un trozo: devuelve [tipo, inicio del contenido, fin].
function* boxes(view: DataView, start = 0, end = view.byteLength): Generator<[string, number, number]> {
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const type = ascii(view, offset + 4);
    let headerSize = 8;
    if (size === 1) {
      if (offset + 16 > end) return;
      size = Number(view.getBigUint64(offset + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) return;
    yield [type, offset + headerSize, offset + size];
    offset += size;
  }
}

const child = (view: DataView, start: number, end: number, type: string) => {
  for (const box of boxes(view, start, end)) if (box[0] === type) return box;
  return null;
};

interface Mp4Facts {
  codecTag: string | null;
  width: number | null;
  height: number | null;
  frameRate: number | null;
  durationSeconds: number | null;
}

function parseMoov(moov: DataView): Mp4Facts {
  const facts: Mp4Facts = { codecTag: null, width: null, height: null, frameRate: null, durationSeconds: null };
  const mvhd = child(moov, 0, moov.byteLength, 'mvhd');
  if (mvhd) {
    const [, s] = mvhd;
    const v1 = moov.getUint8(s) === 1;
    const timescale = moov.getUint32(s + (v1 ? 20 : 12));
    const duration = v1 ? Number(moov.getBigUint64(s + 24)) : moov.getUint32(s + 16);
    if (timescale > 0 && duration > 0 && duration !== 0xffffffff) facts.durationSeconds = duration / timescale;
  }

  for (const [type, s, e] of boxes(moov)) {
    if (type !== 'trak') continue;
    const mdia = child(moov, s, e, 'mdia');
    if (!mdia) continue;
    const hdlr = child(moov, mdia[1], mdia[2], 'hdlr');
    if (!hdlr || ascii(moov, hdlr[1] + 8) !== 'vide') continue;

    const mdhd = child(moov, mdia[1], mdia[2], 'mdhd');
    let timescale = 0;
    if (mdhd) {
      const v1 = moov.getUint8(mdhd[1]) === 1;
      timescale = moov.getUint32(mdhd[1] + (v1 ? 20 : 12));
    }
    const minf = child(moov, mdia[1], mdia[2], 'minf');
    const stbl = minf && child(moov, minf[1], minf[2], 'stbl');
    if (!stbl) continue;

    const stsd = child(moov, stbl[1], stbl[2], 'stsd');
    if (stsd && moov.getUint32(stsd[1] + 4) > 0) {
      const entry = stsd[1] + 8;
      facts.codecTag = ascii(moov, entry + 4);
      // Entrada visual: 8 de cabecera, 6 reservados, 2 de referencia y 16 más antes del ancho y el alto.
      if (entry + 36 <= stsd[2]) {
        facts.width = moov.getUint16(entry + 32) || null;
        facts.height = moov.getUint16(entry + 34) || null;
      }
    }

    // Fotogramas por segundo: la duración más repetida de las muestras (stts) frente a la escala de la pista.
    const stts = child(moov, stbl[1], stbl[2], 'stts');
    if (stts && timescale > 0) {
      const count = moov.getUint32(stts[1] + 4);
      let best = 0;
      let delta = 0;
      for (let i = 0; i < Math.min(count, 64); i += 1) {
        const at = stts[1] + 8 + i * 8;
        if (at + 8 > stts[2]) break;
        const samples = moov.getUint32(at);
        if (samples > best) { best = samples; delta = moov.getUint32(at + 4); }
      }
      if (delta > 0) facts.frameRate = Math.round((timescale / delta) * 100) / 100;
    }
    break;
  }
  return facts;
}

interface BrowserFacts {
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  playable: boolean;
}

// Lo que saca el navegador al cargar solo los metadatos (no se descarga ni se copia el archivo: es una URL local).
function probeInBrowser(file: Blob, timeoutMs = 12000): Promise<BrowserFacts> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (facts: BrowserFacts) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(facts);
    };
    const timer = setTimeout(() => finish({ width: null, height: null, durationSeconds: null, playable: false }), timeoutMs);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => finish({
      width: video.videoWidth || null,
      height: video.videoHeight || null,
      durationSeconds: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null,
      playable: video.videoWidth > 0,
    });
    video.onerror = () => finish({ width: null, height: null, durationSeconds: null, playable: false });
    video.src = url;
  });
}

export async function readVideoFileInfo(file: File): Promise<VideoFileInfo> {
  const container = await sniffContainer(file);
  let facts: Mp4Facts = { codecTag: null, width: null, height: null, frameRate: null, durationSeconds: null };
  if (container === 'mp4' || container === 'mov') {
    try {
      const moov = await readMoov(file);
      if (moov) facts = parseMoov(moov);
    } catch {
      // Un MP4 raro o cortado: se queda con lo que diga el navegador.
    }
  }
  const browser = await probeInBrowser(file);
  const tag = facts.codecTag;
  return {
    container,
    codec: tag ? codecByTag[tag] ?? 'other' : null,
    codecTag: tag,
    width: browser.width ?? facts.width,
    height: browser.height ?? facts.height,
    frameRate: facts.frameRate,
    durationSeconds: facts.durationSeconds ?? browser.durationSeconds,
    playable: browser.playable,
  };
}

// Para probar el lector fuera del navegador (sin <video>).
export const testing = { sniffContainer, readMoov, parseMoov, codecByTag };
