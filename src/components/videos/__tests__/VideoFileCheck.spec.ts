import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import VideoFileCheck from '@/components/videos/VideoFileCheck.vue';
import { videoChecks } from '@/components/videos/videoChecks';
import { clubStorage } from '@/test/factories';
import type { VideoFileInfo } from '@/utils/videoFileInfo';

const GB = 1e9;
const file = { name: 'jornada-13.mp4', size: 6 * GB } as File;
const info = (overrides: Partial<VideoFileInfo> = {}): VideoFileInfo => ({
  container: 'mp4', codec: 'h264', codecTag: 'avc1', width: 1920, height: 1080, frameRate: 25, durationSeconds: 95 * 60, playable: true, ...overrides,
});

function render(fileInfo: VideoFileInfo | null, space = clubStorage({ limitBytes: 100 * GB, usedBytes: 40 * GB, freeBytes: 60 * GB }), extra: Record<string, unknown> = {}) {
  const checks = fileInfo ? videoChecks({ file, info: fileInfo, part: 'Full', space, resuming: false }) : [];
  return mount(VideoFileCheck, { props: { file, info: fileInfo, checks, space, resuming: false, released: 0, ...extra }, slots: { default: '<button>Subir vídeo</button>' } });
}

describe('ficha del vídeo antes de subirlo', () => {
  it('mientras lee el archivo, lo dice y no juzga nada', () => {
    const wrapper = render(null);

    expect(wrapper.text()).toContain('Leyendo el archivo…');
    expect(wrapper.text()).toContain('6 GB');
    expect(wrapper.text()).not.toContain('Obligatorio para subirlo');
  });

  it('apto: cada requisito cumplido y el espacio que quedará', () => {
    const wrapper = render(info());
    const text = wrapper.text();

    expect(text).toContain('Apto para subir');
    expect(text).toContain('Cumple todos los requisitos: ya puedes subirlo.');
    expect(text).toContain('MP4 · H.264');
    expect(text).toContain('1920 × 1080 · 25 fps');
    expect(text).toContain('Obligatorio para subirlo4 de 4');
    expect(text).toContain('Recomendado2 de 2');
    expect(wrapper.find('[role="img"]').attributes('aria-label')).toBe('Ocupado 40 GB, este vídeo 6 GB y libres después 54 GB de 100 GB');
    expect(text).toContain('Subir vídeo');
  });

  it('con avisos se puede subir igual', () => {
    const text = render(info({ width: 1280, height: 720 })).text();

    expect(text).toContain('Apto, con avisos');
    expect(text).toContain('Cumple lo obligatorio. Tiene un aviso, pero se puede subir igual.');
  });

  it('no apto: cuántos requisitos faltan y lo que falta de espacio', () => {
    const full = clubStorage({ limitBytes: 100 * GB, usedBytes: 98 * GB, freeBytes: 2 * GB });
    const wrapper = render(info({ codec: 'hevc' }), full);

    expect(wrapper.text()).toContain('No apto');
    expect(wrapper.text()).toContain('Le faltan 2 requisitos obligatorios');
    expect(wrapper.find('[role="img"]').attributes('aria-label')).toBe('Ocupado 98 GB; este vídeo ocupa 6 GB y faltan 4 GB');
    expect(wrapper.text()).toContain('Faltan');
  });

  it('al reanudar, el vídeo ya cuenta como reservado', () => {
    const space = clubStorage({ limitBytes: 100 * GB, usedBytes: 46 * GB, freeBytes: 54 * GB });
    const text = render(info(), space, { resuming: true }).text();

    expect(text).toContain('(ya reservado)');
    expect(text).toContain('Ya ocupado 40 GB');
  });
});
