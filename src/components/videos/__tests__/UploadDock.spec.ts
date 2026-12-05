import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { describe, expect, it, vi } from 'vitest';
import UploadDock from '@/components/videos/UploadDock.vue';
import { confirmState, settleConfirm } from '@/composables/useConfirm';
import { useVideoUploadStore } from '@/stores/videoUpload';
import { matchVideo, uploadSession } from '@/test/factories';

const Page = defineComponent({ render: () => null });

function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: Page }, { path: '/plantillas/:squadId/partidos/:matchId', name: 'sheet', component: Page }],
  });
  const upload = useVideoUploadStore();
  const wrapper = mount(UploadDock, { global: { plugins: [router] } });
  return { upload, wrapper, router };
}

const file = new File(['0123456789'], 'jornada-13.mp4', { type: 'video/mp4' });
const job = { squadId: 'squad-1', matchId: 'match-1', matchTitle: 'CD Vallobín vs Real Titánico', part: 'FirstHalf' as const, file, contentType: 'video/mp4' };

const button = (wrapper: ReturnType<typeof setup>['wrapper'], text: string) => wrapper.findAll('button').find((b) => b.text().includes(text));

describe('panel de la subida de vídeo', () => {
  it('sin subida no se ve', () => {
    expect(setup().wrapper.find('section').exists()).toBe(false);
  });

  it('subiendo: el partido, el avance y los botones de pausar y cancelar', async () => {
    const { upload, wrapper } = setup();
    upload.job = job;
    upload.status = 'uploading';
    upload.session = uploadSession();
    upload.sentBytes = 4;
    await flushPromises();

    expect(wrapper.text()).toContain('Subiendo el vídeo40 %');
    expect(wrapper.text()).toContain('CD Vallobín vs Real Titánico · 1ª parte');
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('40');

    const pause = vi.spyOn(upload, 'pause').mockImplementation(() => undefined);
    await button(wrapper, 'Pausar')!.trigger('click');
    expect(pause).toHaveBeenCalledOnce();
  });

  it('cancelar pregunta antes y solo cancela si se confirma', async () => {
    const { upload, wrapper } = setup();
    upload.job = job;
    upload.status = 'paused';
    const cancel = vi.spyOn(upload, 'cancel').mockResolvedValue(undefined);
    await flushPromises();

    expect(button(wrapper, 'Reanudar')).toBeDefined();
    await button(wrapper, 'Cancelar la subida')!.trigger('click');
    expect(confirmState.open).toBe(true);
    expect(confirmState.message).toContain('Dejas de subir el vídeo de CD Vallobín vs Real Titánico.');
    settleConfirm(false);
    await flushPromises();
    expect(cancel).not.toHaveBeenCalled();

    await button(wrapper, 'Cancelar la subida')!.trigger('click');
    settleConfirm(true);
    await flushPromises();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('terminada: enlaces al vídeo y a generar un pase', async () => {
    const { upload, wrapper, router } = setup();
    upload.job = job;
    upload.status = 'done';
    upload.result = matchVideo({ title: 'CD Vallobín vs Real Titánico 13-12-2026 (1ª parte)' });
    await flushPromises();

    expect(wrapper.text()).toContain('Vídeo subido');
    expect(wrapper.text()).toContain('CD Vallobín vs Real Titánico 13-12-2026 (1ª parte)');
    expect(wrapper.find('a').attributes('href')).toBe('/plantillas/squad-1/partidos/match-1?tab=video');

    await button(wrapper, 'Generar un pase')!.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/plantillas/squad-1/partidos/match-1?tab=pases&pase=video');
    expect(upload.job).toBeNull();
  });

  it('fallida: el motivo y reintentar', async () => {
    const { upload, wrapper } = setup();
    upload.job = job;
    upload.status = 'failed';
    upload.error = 'No queda espacio de vídeo en el club.';
    const resume = vi.spyOn(upload, 'resume').mockResolvedValue(undefined);
    await flushPromises();

    expect(wrapper.text()).toContain('No se ha podido subir');
    expect(wrapper.text()).toContain('No queda espacio de vídeo en el club.');
    await button(wrapper, 'Reintentar')!.trigger('click');
    expect(resume).toHaveBeenCalledOnce();
  });
});
