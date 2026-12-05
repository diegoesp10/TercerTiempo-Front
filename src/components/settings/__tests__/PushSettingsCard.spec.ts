import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import PushSettingsCard from '@/components/settings/PushSettingsCard.vue';
import { usePushStore } from '@/stores/push';
import { pushSettings, pushSubscription } from '@/test/fakePush';

await vi.hoisted(async () => (await import('@/test/fakePush')).installFakePush());
vi.mock('@/utils/serviceWorker', async () => {
  const { ref } = await import('vue');
  return { serviceWorkerRegistration: async () => null, isStandalone: () => false, installApp: async () => false, installAvailable: ref(false) };
});

/** La tarjeta con los ajustes ya cargados (sin ir a la API). */
function card() {
  const push = usePushStore();
  vi.spyOn(push, 'load').mockResolvedValue();
  push.settings = pushSettings();
  const wrapper = mount(PushSettingsCard);
  return { push, wrapper, toggle: () => wrapper.get('[role="switch"][aria-label="Notificaciones en este dispositivo"]') };
}

describe('PushSettingsCard', () => {
  it('mientras se activan, el interruptor ya está encendido con el anillo girando y dice qué está haciendo', async () => {
    const { push, wrapper, toggle } = card();
    push.busy = true;
    push.step = 'connecting';
    await wrapper.vm.$nextTick();

    expect(toggle().attributes('aria-busy')).toBe('true');
    expect(toggle().attributes('aria-checked')).toBe('false');
    expect(toggle().classes()).toContain('bg-action');
    expect(toggle().find('.busy-spinner').exists()).toBe(true);
    expect(wrapper.get('[role="status"]').text()).toBe('Activando las notificaciones en este dispositivo… Puede tardar unos segundos.');
    expect(wrapper.text()).not.toContain('Desactivadas en este dispositivo');
  });

  it('cuando el navegador pide permiso, dice que hay que aceptarlo en su aviso', async () => {
    const { push, wrapper } = card();
    push.busy = true;
    push.step = 'permission';
    await wrapper.vm.$nextTick();

    expect(wrapper.get('[role="status"]').text()).toBe('Permite las notificaciones en el aviso del navegador.');
  });

  it('mientras se desactivan, el interruptor ya está apagado y lo dice', async () => {
    const { push, wrapper, toggle } = card();
    push.subscription = pushSubscription();
    push.busy = true;
    push.step = 'disabling';
    await wrapper.vm.$nextTick();

    expect(toggle().attributes('aria-checked')).toBe('true');
    expect(toggle().classes()).toContain('bg-slate-300');
    expect(wrapper.get('[role="status"]').text()).toBe('Desactivando las notificaciones en este dispositivo…');
    expect(wrapper.text()).not.toContain('Activadas en este dispositivo');
  });

  it('sin nada en marcha no hay anillo ni línea de estado', async () => {
    const { wrapper, toggle } = card();
    await wrapper.vm.$nextTick();

    expect(toggle().attributes('aria-busy')).toBeUndefined();
    expect(toggle().find('.busy-spinner').exists()).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Desactivadas en este dispositivo');
  });
});
