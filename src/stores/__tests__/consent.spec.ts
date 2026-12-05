import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { ApiError } from '@/api/http';
import { ANALYTICS_SESSION_KEY, ANALYTICS_VISITOR_KEY, useConsentStore } from '@/stores/consent';
import type { CookiePolicyDto } from '@/types/api';

const policy: CookiePolicyDto = { version: '2026-11', updatedAt: '2026-11-01', cookies: [] };

const saved = (version: string, analytics: boolean) =>
  localStorage.setItem('tt.consent', JSON.stringify({ visitorId: 'visitante-1', version, analytics, at: '2026-11-02T10:00:00Z' }));

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('consentimiento de cookies', () => {
  it('sin elección guardada pregunta, y sin analítica', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    const consent = useConsentStore();

    await consent.load();

    expect(consent.needsBanner).toBe(true);
    expect(consent.analyticsAllowed).toBe(false);
  });

  it('una elección de la versión vigente vale; de otra versión, se vuelve a preguntar', async () => {
    vi.spyOn(api.privacy, 'cookies').mockResolvedValue(policy);
    saved('2026-11', true);
    const current = useConsentStore();
    await current.load();
    expect(current.needsBanner).toBe(false);
    expect(current.analyticsAllowed).toBe(true);

    setActivePinia(createPinia());
    saved('2025-01', true);
    const old = useConsentStore();
    await old.load();
    expect(old.needsBanner).toBe(true);
    expect(old.analyticsAllowed).toBe(false);
  });

  it('sin poder leer la política no se pregunta ni se mide nada', async () => {
    vi.spyOn(api.privacy, 'cookies').mockRejectedValue(new ApiError(0, {}));
    saved('2026-11', true);
    const consent = useConsentStore();

    await consent.load();

    expect(consent.needsBanner).toBe(false);
    expect(consent.analyticsAllowed).toBe(false);
  });

  it('aceptar guarda la elección con el mismo visitante', async () => {
    saved('2025-01', false);
    const choose = vi.spyOn(api.privacy, 'consent').mockResolvedValue({ visitorId: 'visitante-1', action: 'AcceptAll', policyVersion: '2026-11', analytics: true, createdAt: '2026-12-05T10:00:00Z' });
    const consent = useConsentStore();
    consent.settingsOpen = true;

    await consent.choose('AcceptAll', true);

    expect(choose).toHaveBeenCalledWith('visitante-1', 'AcceptAll', true);
    expect(JSON.parse(localStorage.getItem('tt.consent')!)).toEqual({ visitorId: 'visitante-1', version: '2026-11', analytics: true, at: '2026-12-05T10:00:00Z' });
    expect(consent.settingsOpen).toBe(false);
  });

  it('rechazar la analítica borra sus identificadores', async () => {
    localStorage.setItem(ANALYTICS_VISITOR_KEY, 'aid');
    sessionStorage.setItem(ANALYTICS_SESSION_KEY, 'sid');
    vi.spyOn(api.privacy, 'consent').mockResolvedValue({ visitorId: 'x', action: 'RejectAll', policyVersion: '2026-11', analytics: false, createdAt: '2026-12-05T10:00:00Z' });
    const consent = useConsentStore();

    await consent.choose('RejectAll');

    expect(consent.consentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.getItem(ANALYTICS_VISITOR_KEY)).toBeNull();
    expect(sessionStorage.getItem(ANALYTICS_SESSION_KEY)).toBeNull();
  });
});
