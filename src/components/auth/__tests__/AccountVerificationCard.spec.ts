import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import AccountVerificationCard from '@/components/auth/AccountVerificationCard.vue';
import { clubAccount, fakeJwt, storeSession } from '@/test/factories';

// Cada tarjeta escucha el foco de la ventana: la de un test no debe seguir escuchando en el siguiente.
enableAutoUnmount(afterEach);

function setup(verifiedAt: string | null) {
  const account = { ...clubAccount(), verifiedAt };
  storeSession({ token: fakeJwt({ email: 'secretaria@vallobin.es' }), account });
  const wrapper = mount(AccountVerificationCard, { global: { stubs: { teleport: true } } });
  return { account, wrapper };
}

const card = (wrapper: ReturnType<typeof setup>['wrapper']) => wrapper.find('[data-testid="verify-account-card"]');
const sendButton = (wrapper: ReturnType<typeof setup>['wrapper']) => wrapper.findAll('button').find((b) => b.text().startsWith('Mandar'))!;

describe('tarjeta «Verifica tu cuenta» de los ajustes', () => {
  it('sin verificar: lo avisa, dice a qué correo llega y lo manda a ese correo', async () => {
    const resend = vi.spyOn(api.auth, 'resendVerification').mockResolvedValue({ email: 'secretaria@vallobin.es' });
    const { wrapper } = setup(null);

    expect(card(wrapper).text()).toContain('Tu cuenta aún no está verificada');
    expect(card(wrapper).text()).toContain('Llega a secretaria@vallobin.es, el correo de tu cuenta.');
    expect(sendButton(wrapper).text()).toBe('Mandarme el correo');

    await sendButton(wrapper).trigger('click');
    await flushPromises();

    expect(resend).toHaveBeenCalledOnce();
    expect(card(wrapper).text()).toContain('Te lo hemos mandado a secretaria@vallobin.es');
    expect(card(wrapper).text()).not.toContain('Tu cuenta aún no está verificada');
    expect(sendButton(wrapper).text()).toBe('Mandarlo otra vez');
  });

  it('verificada no sale', () => {
    const { wrapper } = setup('2026-12-03T10:00:00Z');
    expect(card(wrapper).exists()).toBe(false);
  });

  it('si no se puede mandar (otro hace nada, sin correo configurado...), lo dice', async () => {
    vi.spyOn(api.auth, 'resendVerification').mockRejectedValue(new ApiError(409, {}));
    const { wrapper } = setup(null);

    await sendButton(wrapper).trigger('click');
    await flushPromises();

    expect(card(wrapper).findAll('[role="alert"]').some((a) => a.classes().some((c) => c.includes('danger')))).toBe(true);
    expect(sendButton(wrapper).text()).toBe('Mandarme el correo');
  });

  it('al volver a la pestaña (el enlace se abre en otra) mira si ya está verificada y, si lo está, se va', async () => {
    const { account, wrapper } = setup(null);
    const me = vi.spyOn(api.auth, 'me').mockResolvedValue({ ...account, verifiedAt: '2026-12-05T18:00:00Z' });

    window.dispatchEvent(new Event('focus'));
    await flushPromises();

    expect(me).toHaveBeenCalledOnce();
    expect(card(wrapper).exists()).toBe(false);
  });
});
