import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useConsentStore } from '@/stores/consent';
import { activateBlockedScripts, installConsentScripts, whenAllowed } from '@/utils/consentScripts';

/** Con la política cargada y, si se pide, la analítica aceptada (sin pasar por la API). */
function consentWith(analytics: boolean | null) {
  const consent = useConsentStore();
  consent.policy = { version: '2026-11', updatedAt: '2026-11-01', cookies: [] };
  consent.saved = analytics === null ? null : { visitorId: 'v', version: '2026-11', analytics, at: new Date().toISOString() };
  return consent;
}

function blockedScript(category: string, attrs: Record<string, string> = {}, body = '') {
  const script = document.createElement('script');
  script.type = 'text/plain';
  script.dataset.cookieCategory = category;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  script.textContent = body;
  document.body.append(script);
  return script;
}

// happy-dom no descarga scripts: que lo dé por bueno en vez de avisar en la consola.
beforeEach(() => {
  (window as unknown as { happyDOM?: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM!.settings.handleDisabledFileLoadingAsSuccess = true;
});

describe('lo que espera permiso', () => {
  it('arranca en cuanto se acepta y se para al retirarlo', async () => {
    const consent = consentWith(null);
    const enable = vi.fn();
    const disable = vi.fn();

    whenAllowed('Analytics', enable, disable);
    expect(enable).not.toHaveBeenCalled();

    consent.saved = { visitorId: 'v', version: '2026-11', analytics: true, at: new Date().toISOString() };
    await nextTick();
    expect(enable).toHaveBeenCalledOnce();

    consent.saved = { ...consent.saved, analytics: false };
    await nextTick();
    expect(disable).toHaveBeenCalledOnce();
  });

  it('si ya estaba aceptado al cargar, arranca sin esperar; si nunca lo estuvo, no se «para»', () => {
    consentWith(true);
    const enable = vi.fn();
    whenAllowed('Analytics', enable);
    expect(enable).toHaveBeenCalledOnce();

    consentWith(false);
    const disable = vi.fn();
    whenAllowed('Analytics', vi.fn(), disable);
    expect(disable).not.toHaveBeenCalled();
  });

  it('un script bloqueado pasa a ser normal con sus atributos, y solo los de su categoría', () => {
    blockedScript('Analytics', { src: 'https://example.test/a.js', async: '', 'data-type': 'module' });
    blockedScript('Analytics', {}, 'window.__inline = 1;');
    const other = blockedScript('Marketing', { src: 'https://example.test/m.js' });

    expect(activateBlockedScripts('Analytics')).toBe(true);

    const live = [...document.querySelectorAll<HTMLScriptElement>('script[data-cookie-activated]')];
    expect(live).toHaveLength(2);
    expect(live[0]!.getAttribute('src')).toBe('https://example.test/a.js');
    expect(live[0]!.type).toBe('module');
    expect(live[0]!.hasAttribute('async')).toBe(true);
    expect(live[1]!.textContent).toBe('window.__inline = 1;');
    expect(live[1]!.getAttribute('type')).toBeNull();
    expect(other.type).toBe('text/plain');
    expect(activateBlockedScripts('Analytics')).toBe(false);
  });

  it('los scripts esperan al permiso y, si se retira después de cargarlos, se recarga la página', async () => {
    blockedScript('Analytics', { src: 'https://example.test/a.js' });
    const consent = consentWith(false);
    const reload = vi.fn();

    installConsentScripts(undefined, reload);
    expect(document.querySelector('script[data-cookie-activated]')).toBeNull();

    consent.saved = { ...consent.saved!, analytics: true };
    await nextTick();
    expect(document.querySelector('script[data-cookie-activated]')).not.toBeNull();
    expect(reload).not.toHaveBeenCalled();

    consent.saved = { ...consent.saved, analytics: false };
    await nextTick();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('sin scripts cargados, retirar el permiso no recarga nada', async () => {
    const consent = consentWith(true);
    const reload = vi.fn();
    installConsentScripts(undefined, reload);

    consent.saved = { ...consent.saved!, analytics: false };
    await nextTick();

    expect(reload).not.toHaveBeenCalled();
  });
});
