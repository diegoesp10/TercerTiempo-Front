import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmailAdminPanel from '@/components/admin/EmailAdminPanel.vue';
import { adminApi } from '@/api/admin';
import type { EmailSetupDto, EmailTestDto } from '@/types/api';

vi.mock('@/api/admin', () => ({ adminApi: { emailSetup: vi.fn(), sendTestEmails: vi.fn() } }));

const setup = (over: Partial<EmailSetupDto> = {}): EmailSetupDto => ({
  mode: 'folder',
  server: 'smtppro.zoho.eu:465 (SslOnConnect)',
  sender: 'no-responder@atilen.com',
  replyTo: 'soporte@atilen.com',
  onlyTo: ['@atilen.com'],
  hasCredentials: false,
  problem: null,
  ...over,
});

const results = (outcome: 'Sent' | 'Saved' | 'Failed', detail: string): EmailTestDto => ({
  to: 'soporte@atilen.com',
  results: ['Verificar la cuenta', 'Contraseña nueva'].map((template) => ({ template, subject: `Prueba · ${template}`, outcome, detail })),
});

async function open(value: EmailSetupDto) {
  vi.mocked(adminApi.emailSetup).mockResolvedValue(value);
  const wrapper = mount(EmailAdminPanel, { props: { token: 't' } });
  await flushPromises();
  return wrapper;
}

describe('pestaña «Correo» de la administración', () => {
  beforeEach(() => vi.clearAllMocks());

  it('en pruebas sin el buzón dice que no sale ninguno y qué hacer, sin la contraseña', async () => {
    const wrapper = await open(setup());

    expect(wrapper.text()).toContain('No sale ninguno');
    expect(wrapper.text()).toContain('TT_SMTP_USER');
    expect(wrapper.text()).toContain('smtppro.zoho.eu:465');
    expect(wrapper.text()).toContain('soporte@atilen.com');
    expect(wrapper.text()).toContain('@atilen.com');
    expect(wrapper.text()).toContain('Sin poner');
    // Con solo un dominio en la lista, propone el soporte de ese dominio.
    expect((wrapper.get('input[type="email"]').element as HTMLInputElement).value).toBe('soporte@atilen.com');
  });

  it('sin configurar dice por qué no puede salir ninguno', async () => {
    const wrapper = await open(setup({ mode: 'live', onlyTo: [], problem: 'falta Email:Smtp:UserName, el usuario del servidor' }));

    expect(wrapper.text()).toContain('Sin configurar');
    expect(wrapper.text()).toContain('No puede salir ningún correo: falta Email:Smtp:UserName');
    expect(wrapper.text()).not.toContain('En pruebas, solo a');
  });

  it('manda las pruebas y dice qué ha pasado con cada correo', async () => {
    const wrapper = await open(setup({ mode: 'test', hasCredentials: true }));
    expect(wrapper.text()).toContain('Pruebas');
    expect(wrapper.text()).toContain('Puesto');

    vi.mocked(adminApi.sendTestEmails).mockResolvedValue(results('Sent', 'El servidor smtppro.zoho.eu lo ha aceptado.'));
    await wrapper.get('input[type="email"]').setValue(' prueba@atilen.com ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(adminApi.sendTestEmails).toHaveBeenCalledWith('t', 'prueba@atilen.com');
    expect(wrapper.text()).toContain('El servidor ha aceptado los 2 correos');
    expect(wrapper.findAll('li')).toHaveLength(2);
    expect(wrapper.text()).toContain('Enviado');
    expect(wrapper.text()).toContain('Prueba · Contraseña nueva');
  });

  it('si alguno no sale lo marca como fallo', async () => {
    const wrapper = await open(setup({ mode: 'live', onlyTo: [], hasCredentials: true }));
    expect(wrapper.text()).toContain('Salen todos');

    vi.mocked(adminApi.sendTestEmails).mockResolvedValue(results('Failed', 'No ha salido: el servidor no acepta el usuario o la contraseña.'));
    await wrapper.get('input[type="email"]').setValue('prueba@atilen.com');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('No han salido todos los correos');
    expect(wrapper.text()).toContain('No ha salido: el servidor no acepta el usuario o la contraseña.');
  });

  it('la sesión caducada avisa para volver a entrar', async () => {
    vi.mocked(adminApi.emailSetup).mockRejectedValue({ status: 401 });
    const wrapper = mount(EmailAdminPanel, { props: { token: 't' } });
    await flushPromises();

    expect(wrapper.emitted('unauthorized')).toHaveLength(1);
  });
});
