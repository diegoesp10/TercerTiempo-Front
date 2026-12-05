import { describe, expect, it } from 'vitest';
import { contentTypeFor, formatVideoDuration, MAX_VIDEO_BYTES, resolutionLabel, verdictOf, videoChecks, type CheckInput, type VideoCheck } from '@/components/videos/videoChecks';
import { clubStorage } from '@/test/factories';
import type { VideoFileInfo } from '@/utils/videoFileInfo';

const GB = 1e9;
const info = (overrides: Partial<VideoFileInfo> = {}): VideoFileInfo => ({
  container: 'mp4', codec: 'h264', codecTag: 'avc1', width: 1920, height: 1080, frameRate: 25, durationSeconds: 95 * 60, playable: true, ...overrides,
});
// Solo importan el nombre y lo que ocupa: un archivo de 6 GB de verdad no hace falta.
const file = (size = 6 * GB) => ({ name: 'partido.mp4', size }) as File;
const input = (overrides: Partial<CheckInput> = {}): CheckInput => ({
  file: file(), info: info(), part: 'Full', space: clubStorage({ freeBytes: 60 * GB }), resuming: false, ...overrides,
});
const check = (checks: VideoCheck[], key: VideoCheck['key']) => checks.find((c) => c.key === key);

describe('requisitos de un vídeo de partido', () => {
  it('un MP4 H.264 en 1080p que cabe: apto', () => {
    const checks = videoChecks(input());

    expect(checks.map((c) => [c.key, c.state])).toEqual([
      ['format', 'ok'], ['codec', 'ok'], ['resolution', 'ok'], ['duration', 'ok'], ['size', 'ok'], ['space', 'ok'],
    ]);
    expect(verdictOf(checks)).toBe('ok');
    expect(check(checks, 'resolution')?.detail).toBe('1920 × 1080 · 25 fps');
    expect(check(checks, 'duration')?.detail).toBe('1 h 35 min · partido completo');
    expect(check(checks, 'space')?.detail).toBe('Ocupa 6 GB de los 60 GB libres; después quedarán 54 GB.');
  });

  it('un MOV o un MKV no se puede subir: hay que exportarlo a MP4', () => {
    const mov = check(videoChecks(input({ info: info({ container: 'mov' }) })), 'format');
    const other = check(videoChecks(input({ info: info({ container: 'other', codec: null }) })), 'format');

    expect(mov).toMatchObject({ state: 'fail', required: true });
    expect(mov?.detail).toMatch(/^Es MOV \(QuickTime\)/);
    expect(other?.detail).toMatch(/^No parece un vídeo MP4 ni WebM/);
  });

  it('HEVC del iPhone: no apto, con cómo grabarlo compatible', () => {
    const checks = videoChecks(input({ info: info({ codec: 'hevc' }) }));

    expect(check(checks, 'codec')?.state).toBe('fail');
    expect(check(checks, 'codec')?.detail).toMatch(/«Más compatible»/);
    expect(verdictOf(checks)).toBe('fail');
  });

  it('AV1 y H.264 que el navegador no lee: se puede subir, con aviso', () => {
    expect(check(videoChecks(input({ info: info({ codec: 'av1' }) })), 'codec')?.state).toBe('warn');
    expect(check(videoChecks(input({ info: info({ playable: false }) })), 'codec')?.state).toBe('warn');
  });

  it('WebM: vale si el navegador lo reproduce', () => {
    expect(check(videoChecks(input({ info: info({ container: 'webm', codec: null, playable: true }) })), 'codec')?.state).toBe('ok');
    expect(check(videoChecks(input({ info: info({ container: 'webm', codec: null, playable: false }) })), 'codec')?.state).toBe('fail');
  });

  it('sin códec conocido manda lo que diga el navegador', () => {
    expect(check(videoChecks(input({ info: info({ codec: null, playable: true }) })), 'codec')?.state).toBe('warn');
    expect(check(videoChecks(input({ info: info({ codec: null, playable: false }) })), 'codec')?.state).toBe('fail');
    expect(check(videoChecks(input({ info: info({ codec: 'prores' }) })), 'codec')?.detail).toMatch(/^ProRes: no se reproduce/);
  });

  it('la resolución es recomendada: en 720p o en vertical avisa', () => {
    const low = check(videoChecks(input({ info: info({ width: 1280, height: 720, frameRate: null }) })), 'resolution');
    const vertical = check(videoChecks(input({ info: info({ width: 1080, height: 1920 }) })), 'resolution');
    const fourK = check(videoChecks(input({ info: info({ width: 3840, height: 2160 }) })), 'resolution');

    expect(low).toMatchObject({ required: false, state: 'warn', detail: '1280 × 720 (720p): se verá con menos detalle y el analizador leerá peor los dorsales.' });
    expect(vertical?.detail).toMatch(/en vertical/);
    expect(fourK).toMatchObject({ state: 'ok', detail: '3840 × 2160 · 25 fps: el servidor lo deja en 1080p al comprimirlo' });
    expect(verdictOf(videoChecks(input({ info: info({ width: 1280, height: 720 }) })))).toBe('warn');
  });

  it('avisa si la duración no cuadra con lo que se dice que es', () => {
    const shortFull = check(videoChecks(input({ info: info({ durationSeconds: 45 * 60 }) })), 'duration');
    const longHalf = check(videoChecks(input({ part: 'FirstHalf' })), 'duration');

    expect(shortFull?.state).toBe('warn');
    expect(shortFull?.detail).toMatch(/elige «1ª parte» o «2ª parte»/);
    expect(longHalf?.detail).toMatch(/elige «Partido completo»/);
    expect(check(videoChecks(input({ part: null })), 'duration')).toBeUndefined();
  });

  it('hasta 20 GB por archivo', () => {
    expect(check(videoChecks(input({ file: file(MAX_VIDEO_BYTES) })), 'size')?.state).toBe('ok');
    const big = check(videoChecks(input({ file: file(MAX_VIDEO_BYTES + 1), space: clubStorage({ freeBytes: 100 * GB }) })), 'size');
    expect(big?.state).toBe('fail');
    expect(big?.detail).toMatch(/^Ocupa 20 GB\. Súbelo en dos partes/);
  });

  it('tiene que caber en el espacio del club, salvo que sea la subida que se quedó a medias', () => {
    const full = check(videoChecks(input({ space: clubStorage({ freeBytes: 2 * GB }) })), 'space');
    const resuming = check(videoChecks(input({ space: clubStorage({ freeBytes: 0 }), resuming: true })), 'space');
    const unknown = check(videoChecks(input({ space: null })), 'space');

    expect(full).toMatchObject({ state: 'fail', detail: 'Ocupa 6 GB y al club le quedan 2 GB. Borrad vídeos que ya no necesitéis o pedid al club que amplíe el espacio desde su licencia.' });
    expect(resuming?.state).toBe('ok');
    expect(unknown?.state).toBe('warn');
  });

  it('ayudas de formato', () => {
    expect(formatVideoDuration(20)).toBe('20 s');
    expect(formatVideoDuration(45 * 60)).toBe('45 min');
    expect(formatVideoDuration(125 * 60)).toBe('2 h 05 min');
    expect(resolutionLabel(info({ width: null }))).toBeNull();
    expect(contentTypeFor(info())).toBe('video/mp4');
    expect(contentTypeFor(info({ container: 'webm' }))).toBe('video/webm');
    expect(contentTypeFor(info({ container: 'mov' }))).toBeNull();
    expect(contentTypeFor(null)).toBeNull();
  });
});
