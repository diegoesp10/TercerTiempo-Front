import { describe, expect, it } from 'vitest';
import { testing } from '@/utils/videoFileInfo';

const { sniffContainer, readMoov, parseMoov } = testing;

// Un MP4 se arma con cajas: 4 bytes de tamaño, 4 de tipo y su contenido. Aquí se arman a mano las que lee la web.
const bytes = (...parts: (Uint8Array | number[])[]) => {
  const all = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
};
const ascii = (text: string) => Uint8Array.from([...text].map((c) => c.charCodeAt(0)));
const u16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const zeros = (n: number) => new Uint8Array(n);
const box = (type: string, ...content: (Uint8Array | number[])[]) => {
  const body = bytes(...content);
  return bytes(u32(8 + body.length), ascii(type), body);
};

/** La caja moov de un vídeo: duración, códec, tamaño de la imagen y fotogramas por segundo. */
function moov({ codec = 'avc1', width = 1920, height = 1080, timescale = 30_000, frameDelta = 1_001, seconds = 5_400 } = {}) {
  const mvhd = box('mvhd', zeros(4), u32(0), u32(0), u32(1_000), u32(seconds * 1_000), zeros(80));
  const mdhd = box('mdhd', zeros(4), u32(0), u32(0), u32(timescale), u32(seconds * timescale), zeros(4));
  const hdlr = box('hdlr', zeros(4), zeros(4), ascii('vide'), zeros(12), ascii('VideoHandler'), [0]);
  const sampleEntry = bytes(u32(86), ascii(codec), zeros(24), u16(width), u16(height), zeros(50));
  const stsd = box('stsd', zeros(4), u32(1), sampleEntry);
  const stts = box('stts', zeros(4), u32(2), u32(3), u32(2_002), u32(160_000), u32(frameDelta));
  const sound = box('trak', box('mdia', box('hdlr', zeros(4), zeros(4), ascii('soun'), zeros(12))));
  const video = box('trak', box('mdia', mdhd, hdlr, box('minf', box('stbl', stsd, stts))));
  return box('moov', mvhd, sound, video);
}

const ftyp = (brand = 'isom') => box('ftyp', ascii(brand), u32(512), ascii('isomiso2avc1mp41'));
const blob = (...parts: Uint8Array[]) => new Blob(parts as BlobPart[]);
const view = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);

describe('lector de vídeos en el navegador', () => {
  it('reconoce el contenedor por su firma, no por la extensión', async () => {
    expect(await sniffContainer(blob(ftyp()))).toBe('mp4');
    expect(await sniffContainer(blob(ftyp('qt  ')))).toBe('mov');
    expect(await sniffContainer(blob(box('moov', zeros(8))))).toBe('mov');
    expect(await sniffContainer(blob(bytes(u32(0x1a45dfa3), zeros(20), ascii('webm'), zeros(8))))).toBe('webm');
    expect(await sniffContainer(blob(bytes(u32(0x1a45dfa3), zeros(20), ascii('matroska'), zeros(8))))).toBe('matroska');
    expect(await sniffContainer(blob(ascii('no soy un vídeo, soy un PDF')))).toBe('other');
    expect(await sniffContainer(blob(ascii('corto')))).toBe('other');
  });

  it('salta de caja en caja hasta la moov, aunque esté al final', async () => {
    const data = moov();
    const found = await readMoov(blob(ftyp(), box('free', zeros(16)), box('mdat', zeros(1_000)), data));

    expect(found?.byteLength).toBe(data.length - 8);
  });

  it('entiende las cajas de tamaño de 64 bits (mdat de más de 4 GB)', async () => {
    const mdat = bytes(u32(1), ascii('mdat'), u32(0), u32(16 + 64), zeros(64));

    const found = await readMoov(blob(ftyp(), mdat, moov()));

    expect(found).not.toBeNull();
  });

  it('sin moov (o cortado) no inventa nada', async () => {
    expect(await readMoov(blob(ftyp(), box('mdat', zeros(32))))).toBeNull();
    expect(await readMoov(blob(bytes(u32(4), ascii('ftyp'))))).toBeNull();
  });

  it('saca duración, códec, tamaño y fotogramas por segundo de la pista de vídeo', async () => {
    const found = await readMoov(blob(ftyp(), moov()));

    expect(parseMoov(found!)).toEqual({ codecTag: 'avc1', width: 1920, height: 1080, frameRate: 29.97, durationSeconds: 5_400 });
  });

  it('un vídeo HEVC en vertical', () => {
    const data = moov({ codec: 'hvc1', width: 1080, height: 1920, timescale: 600, frameDelta: 20 });

    expect(parseMoov(view(data.subarray(8)))).toMatchObject({ codecTag: 'hvc1', width: 1080, height: 1920, frameRate: 30 });
    expect(testing.codecByTag.hvc1).toBe('hevc');
  });
});
