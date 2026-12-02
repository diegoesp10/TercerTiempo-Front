import type { ClubStorageDto, VideoPart } from '@/types/api';
import { formatStorage, videoPartLabels } from '@/utils/format';
import type { VideoCodec, VideoContainer, VideoFileInfo } from '@/utils/videoFileInfo';

// Requisitos de un vídeo de partido, con lo que tiene el archivo elegido. «Obligatorio» decide si se puede subir;
// «Recomendado» solo avisa. Los obligatorios son los mismos que comprueba la API (formato, tamaño y espacio del club) más
// el códec, porque un vídeo que el navegador no reproduce no le sirve a la plantilla mientras no se comprime.

// Lo admite la API (Videos:MaxSizeMb, 20 GiB); aquí se cuenta en GB de 1000 MB, como todo lo que ve el usuario del
// espacio, para que «hasta 20 GB» y lo que ocupa el archivo se lean en la misma unidad.
export const MAX_VIDEO_BYTES = 20e9;

export type CheckState = 'ok' | 'warn' | 'fail';

export interface VideoCheck {
  key: 'format' | 'codec' | 'resolution' | 'duration' | 'size' | 'space';
  /** El requisito, tal cual se cumple: «Formato MP4 o WebM». */
  rule: string;
  required: boolean;
  state: CheckState;
  /** Lo que tiene el archivo, o qué hacer si no lo cumple. */
  detail: string;
}

export const containerLabels: Record<VideoContainer, string> = {
  mp4: 'MP4', mov: 'MOV (QuickTime)', webm: 'WebM', matroska: 'MKV', other: 'desconocido',
};

export const codecLabels: Record<VideoCodec, string> = {
  h264: 'H.264', hevc: 'HEVC (H.265)', av1: 'AV1', vp9: 'VP9', vp8: 'VP8', mpeg4: 'MPEG-4 Part 2', prores: 'ProRes', other: 'otro',
};

export const contentTypeFor = (info: VideoFileInfo | null) =>
  info?.container === 'mp4' ? 'video/mp4' : info?.container === 'webm' ? 'video/webm' : null;

export const formatVideoDuration = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return `${Math.max(1, Math.round(seconds))} s`;
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
};

/** «1080p» con el lado corto, para que un vídeo en vertical cuente igual. */
export const resolutionLabel = (info: VideoFileInfo) =>
  info.width && info.height ? `${info.width} × ${info.height}` : null;

export interface CheckInput {
  file: File;
  info: VideoFileInfo;
  part: VideoPart | null;
  space: ClubStorageDto | null;
  /** Es la misma subida que se quedó a medias: ya tiene su sitio reservado en el espacio del club. */
  resuming: boolean;
}

function formatCheck({ info }: CheckInput): VideoCheck {
  const rule = 'Formato MP4 o WebM';
  if (info.container === 'mp4' || info.container === 'webm') return { key: 'format', rule, required: true, state: 'ok', detail: containerLabels[info.container] };
  const what = info.container === 'other' ? 'No parece un vídeo MP4 ni WebM.' : `Es ${containerLabels[info.container]}, que no todos los navegadores reproducen.`;
  return { key: 'format', rule, required: true, state: 'fail', detail: `${what} Expórtalo a MP4 (H.264) desde la cámara, el móvil o un editor.` };
}

function codecCheck({ info }: CheckInput): VideoCheck {
  const rule = info.container === 'webm' ? 'Vídeo que reproduce el navegador' : 'Vídeo en H.264';
  const base = { key: 'codec' as const, rule, required: true };
  if (info.container === 'webm') {
    return info.playable
      ? { ...base, state: 'ok', detail: 'WebM que tu navegador reproduce' }
      : { ...base, state: 'fail', detail: 'Tu navegador no consigue leer la imagen de este WebM. Expórtalo a MP4 (H.264).' };
  }
  switch (info.codec) {
    case 'h264':
      return info.playable
        ? { ...base, state: 'ok', detail: 'H.264, el que se ve en cualquier navegador' }
        : { ...base, state: 'warn', detail: 'H.264, pero tu navegador no ha conseguido leer la imagen: si después no se ve, expórtalo de nuevo.' };
    case 'hevc':
      return { ...base, state: 'fail', detail: 'HEVC (H.265): muchos navegadores no lo reproducen. Expórtalo a H.264; en el iPhone se graba así con Ajustes › Cámara › Formatos › «Más compatible».' };
    case 'av1':
      return { ...base, state: 'warn', detail: 'AV1: lo reproducen los navegadores recientes y el servidor lo pasa a H.264 al comprimirlo.' };
    case null:
      return info.playable
        ? { ...base, state: 'warn', detail: 'No se ha podido leer el códec, pero tu navegador lo reproduce.' }
        : { ...base, state: 'fail', detail: 'No se ha podido leer el vídeo. Expórtalo a MP4 (H.264).' };
    default:
      return { ...base, state: 'fail', detail: `${codecLabels[info.codec]}: no se reproduce en el navegador. Expórtalo a MP4 (H.264).` };
  }
}

function resolutionCheck({ info }: CheckInput): VideoCheck {
  const rule = 'Al menos 1080p (Full HD)';
  const base = { key: 'resolution' as const, rule, required: false };
  const size = resolutionLabel(info);
  if (!info.width || !info.height || !size) return { ...base, state: 'warn', detail: 'No se ha podido leer la resolución.' };
  const fps = info.frameRate ? ` · ${Math.round(info.frameRate)} fps` : '';
  const short = Math.min(info.width, info.height);
  const vertical = info.height > info.width;
  if (vertical) return { ...base, state: 'warn', detail: `${size}${fps}, en vertical: se verá con bandas y el analizador lee peor el campo. Mejor en horizontal.` };
  if (short >= 1080) return { ...base, state: 'ok', detail: short > 1080 ? `${size}${fps}: el servidor lo deja en 1080p al comprimirlo` : `${size}${fps}` };
  return { ...base, state: 'warn', detail: `${size}${fps} (${short}p): se verá con menos detalle y el analizador leerá peor los dorsales.` };
}

function durationCheck({ info, part }: CheckInput): VideoCheck | null {
  if (!info.durationSeconds) return null;
  const length = formatVideoDuration(info.durationSeconds);
  const minutes = info.durationSeconds / 60;
  const base = { key: 'duration' as const, rule: 'Dura lo que dice «Qué subes»', required: false };
  if (part === 'Full' && minutes < 60) {
    return { ...base, state: 'warn', detail: `Dura ${length}: si es solo una parte, elige «${videoPartLabels.FirstHalf}» o «${videoPartLabels.SecondHalf}».` };
  }
  if ((part === 'FirstHalf' || part === 'SecondHalf') && minutes > 75) {
    return { ...base, state: 'warn', detail: `Dura ${length}: si es el partido entero, elige «${videoPartLabels.Full}».` };
  }
  return { ...base, state: 'ok', detail: part ? `${length} · ${videoPartLabels[part].toLowerCase()}` : length };
}

function sizeCheck({ file }: CheckInput): VideoCheck {
  const rule = 'Hasta 20 GB por archivo';
  return file.size <= MAX_VIDEO_BYTES
    ? { key: 'size', rule, required: true, state: 'ok', detail: formatStorage(file.size) }
    : { key: 'size', rule, required: true, state: 'fail', detail: `Ocupa ${formatStorage(file.size)}. Súbelo en dos partes (1ª y 2ª) o reexpórtalo con menos calidad.` };
}

function spaceCheck({ file, space, resuming }: CheckInput): VideoCheck {
  const rule = 'Cabe en el espacio de vídeo del club';
  const base = { key: 'space' as const, rule, required: true };
  if (resuming) return { ...base, state: 'ok', detail: 'Es la subida que se quedó a medias: ya tiene su sitio reservado.' };
  if (!space) return { ...base, state: 'warn', detail: 'No se ha podido consultar ahora; se comprueba al empezar la subida.' };
  if (file.size <= space.freeBytes) {
    return { ...base, state: 'ok', detail: `Ocupa ${formatStorage(file.size)} de los ${formatStorage(space.freeBytes)} libres; después quedarán ${formatStorage(space.freeBytes - file.size)}.` };
  }
  return {
    ...base,
    state: 'fail',
    detail: `Ocupa ${formatStorage(file.size)} y al club le quedan ${formatStorage(space.freeBytes)}. Borrad vídeos que ya no necesitéis o pedid al club que amplíe el espacio desde su licencia.`,
  };
}

export function videoChecks(input: CheckInput): VideoCheck[] {
  return [formatCheck(input), codecCheck(input), resolutionCheck(input), durationCheck(input), sizeCheck(input), spaceCheck(input)]
    .filter((check): check is VideoCheck => check !== null);
}

export function verdictOf(checks: VideoCheck[]): CheckState {
  if (checks.some((c) => c.state === 'fail')) return 'fail';
  return checks.some((c) => c.state === 'warn') ? 'warn' : 'ok';
}
