import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { ANALYTICS_SESSION_KEY, ANALYTICS_VISITOR_KEY, globalPrivacyControl, useConsentStore } from '@/stores/consent';
import type { ConsentDto, CookiePolicyDto } from '@/types/api';

const policy: CookiePolicyDto = { version: '2026-11', updatedAt: '2026-11-01', cookies: [] };

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const saved = (version: string, analytics: boolean, at = daysAgo(3)) =>
  localStorage.setItem('tt.consent', JSON.stringify({ visitorId: 'visitante-1', version, analytics, at }));
const answer = (action: ConsentDto['action'], analytics: boolean): ConsentDto =>
  ({ visitorId: 'visitante-1', action, policyVersion: '2026-11', analytics, createdAt: '2026-12-05T10:00:00Z' });

afterEach(() => {
  vi.useRealTimers();
});

describe('consentimiento de cookies', () => {
  it('sin elección guardada pregunta, y sin analítica', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    const consent = useConsentStore();

    await consent.load();

    expect(consent.needsBanner).toBe(true);
    expect(consent.bannerVisible).toBe(true);
    expect(consent.analyticsAllowed).toBe(false);
  });

  it('una elección de la versión vigente vale; de otra versión, se vuelve a preguntar', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    saved('2026-11', true);
    const current = useConsentStore();
    await current.load();
    expect(current.needsBanner).toBe(false);
    expect(current.bannerVisible).toBe(false);
    expect(current.analyticsAllowed).toBe(true);

    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());
    saved('2025-01', true);
    const old = useConsentStore();
    await old.load();
    expect(old.needsBanner).toBe(true);
    expect(old.analyticsAllowed).toBe(false);
  });

  it('una elección de hace más de un año caduca: se vuelve a preguntar y no se mide', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    saved('2026-11', true, '2026-11-02T10:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-11-01T10:00:00Z'));
    const consent = useConsentStore();
    await consent.load();
    expect(consent.analyticsAllowed).toBe(true);

    vi.setSystemTime(new Date('2027-11-03T10:00:00Z'));
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());
    const later = useConsentStore();
    await later.load();
    expect(later.needsBanner).toBe(true);
    expect(later.analyticsAllowed).toBe(false);
  });

  it('sin poder leer la política no se pregunta ni se mide nada', async () => {
    vi.spyOn(api.privacy, 'cookies').mockRejectedValue(new ApiError(0, {}));
    saved('2026-11', true);
    const consent = useConsentStore();

    await consent.load();

    expect(consent.needsBanner).toBe(false);
    expect(consent.analyticsAllowed).toBe(false);
  });

  it('las necesarias y las preferencias valen siempre; la analítica, solo con permiso', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    const consent = useConsentStore();
    await consent.load();

    expect(consent.allows('Necessary')).toBe(true);
    expect(consent.allows('Preferences')).toBe(true);
    expect(consent.allows('Analytics')).toBe(false);

    vi.spyOn(api.privacy, 'consent').mockResolvedValue(answer('AcceptAll', true));
    await consent.choose('AcceptAll');
    expect(consent.allows('Analytics')).toBe(true);
  });

  it('abrir las preferencias pide la política si aún no está, y cerrarlas no elige nada', async () => {
    const cookies = vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    const consent = useConsentStore();

    consent.openPreferences();
    expect(consent.preferencesOpen).toBe(true);
    // Las preferencias van en una ventana: el aviso flotante se aparta y el pie no le guarda sitio.
    expect(consent.bannerVisible).toBe(false);
    expect(cookies).toHaveBeenCalledOnce();

    consent.closePreferences();
    await vi.waitFor(() => expect(consent.policy).not.toBeNull());
    expect(consent.preferencesOpen).toBe(false);
    expect(consent.saved).toBeNull();
    expect(consent.bannerVisible).toBe(true);
  });

  it('aceptar guarda la elección con el mismo visitante y cierra las preferencias', async () => {
    saved('2025-01', false);
    const choose = vi.spyOn(api.privacy, 'consent').mockResolvedValue(answer('AcceptAll', true));
    const consent = useConsentStore();
    consent.openPreferences();

    await consent.choose('AcceptAll');

    expect(choose).toHaveBeenCalledWith('visitante-1', 'AcceptAll', true);
    expect(JSON.parse(localStorage.getItem('tt.consent')!)).toEqual({ visitorId: 'visitante-1', version: '2026-11', analytics: true, at: '2026-12-05T10:00:00Z' });
    expect(consent.preferencesOpen).toBe(false);
  });

  it('rechazar todo nunca manda la analítica activada; «guardar» manda lo elegido', async () => {
    const choose = vi.spyOn(api.privacy, 'consent').mockResolvedValue(answer('RejectAll', false));
    const consent = useConsentStore();

    await consent.choose('RejectAll', true);
    expect(choose).toHaveBeenLastCalledWith(expect.any(String), 'RejectAll', false);

    await consent.choose('Custom', true);
    expect(choose).toHaveBeenLastCalledWith(expect.any(String), 'Custom', true);
  });

  it('si falla el registro, la elección no se guarda y las preferencias siguen abiertas', async () => {
    vi.spyOn(api.privacy, 'consent').mockRejectedValue(new ApiError(0, {}));
    const consent = useConsentStore();
    consent.preferencesOpen = true;

    await expect(consent.choose('AcceptAll')).rejects.toBeInstanceOf(ApiError);

    expect(consent.saved).toBeNull();
    expect(consent.preferencesOpen).toBe(true);
    expect(localStorage.getItem('tt.consent')).toBeNull();
  });

  it('rechazar la analítica borra sus identificadores', async () => {
    localStorage.setItem(ANALYTICS_VISITOR_KEY, 'aid');
    sessionStorage.setItem(ANALYTICS_SESSION_KEY, 'sid');
    vi.spyOn(api.privacy, 'consent').mockResolvedValue({ ...answer('RejectAll', false), visitorId: 'x' });
    const consent = useConsentStore();

    await consent.choose('RejectAll');

    expect(consent.consentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.getItem(ANALYTICS_VISITOR_KEY)).toBeNull();
    expect(sessionStorage.getItem(ANALYTICS_SESSION_KEY)).toBeNull();
  });

  it('lo que se elige en otra pestaña vale también en esta', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    const consent = useConsentStore();
    await consent.load();
    expect(consent.analyticsAllowed).toBe(false);

    saved('2026-11', true);
    window.dispatchEvent(new StorageEvent('storage', { key: 'tt.consent' }));

    expect(consent.analyticsAllowed).toBe(true);
    expect(consent.needsBanner).toBe(false);
  });

  it('lee la señal de Control Global de Privacidad del navegador', () => {
    expect(globalPrivacyControl()).toBe(false);
    vi.stubGlobal('navigator', { ...navigator, globalPrivacyControl: true });
    expect(globalPrivacyControl()).toBe(true);
  });
});
