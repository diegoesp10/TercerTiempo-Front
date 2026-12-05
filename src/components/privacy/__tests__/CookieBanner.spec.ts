import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import CookieBanner from '@/components/privacy/CookieBanner.vue';
import PrivacyChoicesIcon from '@/components/privacy/PrivacyChoicesIcon.vue';
import { useConsentStore } from '@/stores/consent';
import type { ConsentDto, CookiePolicyDto } from '@/types/api';

const policy: CookiePolicyDto = {
  version: '2026-11',
  updatedAt: '2026-11-01',
  cookies: [
    { id: 'c1', category: 'Necessary', storage: 'Cookie', provider: 'Atilen', purpose: 'Renovar tu sesión', duration: '30 días', sortOrder: 1, requiresConsent: false },
    { id: 'c2', category: 'Analytics', storage: 'LocalStorage', provider: 'Atilen', purpose: 'Identificador anónimo de la analítica', duration: '13 meses', sortOrder: 2, requiresConsent: true },
  ],
};

const answer = (action: ConsentDto['action'], analytics: boolean): ConsentDto =>
  ({ visitorId: 'v', action, policyVersion: '2026-11', analytics, createdAt: new Date().toISOString() });

const RouterLink = defineComponent({ props: { to: { type: String, required: true } }, setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) });

function setup(saved: { analytics: boolean } | null = null) {
  const consent = useConsentStore();
  consent.policy = policy;
  consent.saved = saved && { visitorId: 'v', version: '2026-11', analytics: saved.analytics, at: new Date().toISOString() };
  const wrapper = mount(CookieBanner, { attachTo: document.body, global: { stubs: { RouterLink, teleport: true } } });
  return { consent, wrapper };
}

type Wrapper = ReturnType<typeof setup>['wrapper'];
const button = (wrapper: Wrapper, text: string) => wrapper.findAll('button').find((b) => b.text() === text || b.attributes('aria-label') === text);
const switches = (wrapper: Wrapper) => wrapper.findAll('[role="switch"]');
const banner = (wrapper: Wrapper) => wrapper.find('[data-testid="cookie-panel"]');
const preferences = (wrapper: Wrapper) => wrapper.find('[data-testid="cookie-preferences"]');

describe('aviso y preferencias de cookies', () => {
  it('sin elección enseña el aviso con personalizar, rechazar todo y aceptar todo', () => {
    const { wrapper } = setup();

    expect(banner(wrapper).text()).toContain('Cookies en Atilen');
    expect(wrapper.find('a[href="/cookies"]').exists()).toBe(true);
    expect(button(wrapper, 'Personalizar')).toBeDefined();
    expect(button(wrapper, 'Rechazar todo')).toBeDefined();
    expect(button(wrapper, 'Aceptar todo')).toBeDefined();
    expect(switches(wrapper)).toHaveLength(0);
  });

  it('con una elección vigente no se ve', () => {
    const { wrapper } = setup({ analytics: false });
    expect(banner(wrapper).exists()).toBe(false);
    expect(preferences(wrapper).exists()).toBe(false);
  });

  it('rechazar todo desde el aviso lo registra y el aviso se va', async () => {
    const consent = vi.spyOn(api.privacy, 'consent').mockResolvedValue(answer('RejectAll', false));
    const { wrapper } = setup();

    await button(wrapper, 'Rechazar todo')!.trigger('click');
    await flushPromises();

    expect(consent).toHaveBeenCalledWith(expect.any(String), 'RejectAll', false);
    expect(banner(wrapper).exists()).toBe(false);
  });

  it('personalizar abre la ventana: un interruptor por categoría, las necesarias fijas y la analítica apagada', async () => {
    const { wrapper } = setup();

    await button(wrapper, 'Personalizar')!.trigger('click');

    // El aviso flotante se aparta mientras está abierta la ventana.
    expect(banner(wrapper).exists()).toBe(false);
    expect(wrapper.get('[role="dialog"][aria-modal="true"]').attributes('aria-label')).toBe('Preferencias de cookies');
    const [necessary, preferences, analytics] = switches(wrapper);
    expect(necessary!.attributes('aria-checked')).toBe('true');
    expect(necessary!.attributes('disabled')).toBeDefined();
    expect(preferences!.attributes('aria-checked')).toBe('true');
    expect(preferences!.attributes('disabled')).toBeDefined();
    expect(analytics!.attributes('aria-checked')).toBe('false');
    expect(analytics!.attributes('disabled')).toBeUndefined();
    expect(wrapper.text()).toContain('Siempre activas');
    expect(document.activeElement?.textContent).toBe('Preferencias de cookies');
  });

  it('lo que guarda cada categoría va tras su «i», no a la vista', async () => {
    const { wrapper } = setup();
    await button(wrapper, 'Personalizar')!.trigger('click');

    expect(preferences(wrapper).text()).not.toContain('Identificador anónimo de la analítica');
    await button(wrapper, 'Qué guarda «Analítica propia»')!.trigger('click');

    expect(wrapper.text()).toContain('Identificador anónimo de la analítica');
    expect(wrapper.text()).toContain('13 meses');
  });

  it('guardar preferencias manda lo elegido en los interruptores', async () => {
    const consent = vi.spyOn(api.privacy, 'consent').mockResolvedValue(answer('Custom', true));
    const { wrapper } = setup();
    await button(wrapper, 'Personalizar')!.trigger('click');

    const analytics = switches(wrapper)[2]!;
    await analytics.trigger('click');
    expect(analytics.attributes('aria-checked')).toBe('true');
    expect(wrapper.text()).toContain('Activada');
    await button(wrapper, 'Guardar preferencias')!.trigger('click');
    await flushPromises();

    expect(consent).toHaveBeenCalledWith(expect.any(String), 'Custom', true);
    expect(preferences(wrapper).exists()).toBe(false);
    expect(banner(wrapper).exists()).toBe(false);
  });

  it('cerrar la ventana sin elegir vuelve al aviso y no elige nada', async () => {
    const consent = vi.spyOn(api.privacy, 'consent');
    const { wrapper } = setup();
    await button(wrapper, 'Personalizar')!.trigger('click');

    await button(wrapper, 'Cerrar')!.trigger('click');
    await flushPromises();

    expect(preferences(wrapper).exists()).toBe(false);
    expect(banner(wrapper).text()).toContain('Cookies en Atilen');
    expect(consent).not.toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe('Personalizar');
  });

  it('abierta desde el pie con una elección guardada: enseña la elección, se cierra con Escape y devuelve el foco', async () => {
    const { consent, wrapper } = setup({ analytics: true });
    const trigger = document.createElement('button');
    trigger.textContent = 'Preferencias de cookies';
    document.body.append(trigger);
    trigger.focus();

    consent.openPreferences();
    await flushPromises();

    expect(switches(wrapper)[2]!.attributes('aria-checked')).toBe('true');
    expect(banner(wrapper).exists()).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();

    expect(preferences(wrapper).exists()).toBe(false);
    expect(banner(wrapper).exists()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('si no se puede registrar, lo dice y deja el aviso abierto', async () => {
    vi.spyOn(api.privacy, 'consent').mockRejectedValue(new ApiError(0, {}));
    const { wrapper } = setup();

    await button(wrapper, 'Aceptar todo')!.trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(banner(wrapper).exists()).toBe(true);
  });

  it('con la señal de Control Global de Privacidad lo avisa y deja la analítica apagada', async () => {
    vi.stubGlobal('navigator', { ...navigator, globalPrivacyControl: true });
    const { wrapper } = setup();

    await button(wrapper, 'Personalizar')!.trigger('click');

    expect(wrapper.find('[data-testid="gpc-note"]').exists()).toBe(true);
    expect(switches(wrapper)[2]!.attributes('aria-checked')).toBe('false');
  });
});

describe('icono de las opciones de privacidad', () => {
  it('es decorativo: el nombre lo pone el texto que lo acompaña', () => {
    const svg = mount(PrivacyChoicesIcon).get('svg');
    expect(svg.attributes('aria-hidden')).toBe('true');
    expect(svg.attributes('focusable')).toBe('false');
  });
});
