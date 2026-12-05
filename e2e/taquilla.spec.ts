import { expect, test, type Page } from '@playwright/test';
import { mockApi, reply } from './support/mockApi';

const TOKEN = 'PUERTA-1';
const team = (id: string, name: string, shortName: string) => ({ id, name, shortName, crestUrl: null });

/** La taquilla abierta de un partido en la API simulada: suma (o resta) lo que le llega, como la de verdad. */
function boxOfficeServer() {
  const state = {
    matchId: '22222222-2222-4222-8222-222222222222',
    teamName: 'CD Vallobín',
    match: {
      id: '22222222-2222-4222-8222-222222222222', seasonId: 'season-2026', matchday: 13, kickoffAt: new Date().toISOString(), status: 'Scheduled',
      homeTeam: team('33333333-3333-4333-8333-333333333333', 'CD Vallobín', 'VAL'), awayTeam: team('44444444-4444-4444-8444-444444444444', 'Real Titánico', 'TIT'),
      homeGoals: null, awayGoals: null, venue: 'La Florida',
    },
    currency: 'EUR', status: 'Open', canOpen: false, byDoor: true, openedAt: new Date().toISOString(), closedAt: null,
    tickets: [
      { id: 'general', name: 'General', priceCents: 500, count: 0, amountCents: 0, mine: 0 },
      { id: 'socio', name: 'Socio', priceCents: 200, count: 0, amountCents: 0, mine: 0 },
    ],
    freeEntries: 0, freeEntriesMine: 0, people: 0, revenueCents: 0, peopleMine: 0, revenueMineCents: 0, otherDevices: 0,
    stamp: 'stamp-0', doorToken: null, doorLinkLastDay: null, own: null,
  };
  const recount = () => {
    state.people = state.freeEntries + state.tickets.reduce((n, t) => n + t.count, 0);
    state.revenueCents = state.tickets.reduce((n, t) => n + t.amountCents, 0);
    state.peopleMine = state.freeEntriesMine + state.tickets.reduce((n, t) => n + t.mine, 0);
    state.revenueMineCents = state.tickets.reduce((n, t) => n + t.mine * t.priceCents, 0);
    state.stamp = `stamp-${state.people}`;
  };
  const apply = (operations: { kind: 'Enter' | 'Undo'; ticketId: string | null }[]) => {
    for (const op of operations) {
      const delta = op.kind === 'Enter' ? 1 : -1;
      if (op.ticketId === null) {
        state.freeEntries += delta;
        state.freeEntriesMine += delta;
      } else {
        const ticket = state.tickets.find((t) => t.id === op.ticketId)!;
        ticket.count += delta;
        ticket.mine += delta;
        ticket.amountCents = ticket.count * ticket.priceCents;
      }
    }
    recount();
  };
  return { state, apply };
}

async function openDoor(page: Page) {
  const server = boxOfficeServer();
  const api = await mockApi(page, {
    [`GET /api/box-office/:token`]: (_call, { token }) => (token === TOKEN ? server.state : null),
    [`GET /api/box-office/:token/stamp`]: () => ({ stamp: server.state.stamp }),
    [`POST /api/box-office/:token/entries`]: (call) => {
      server.apply((call.body as { operations: { kind: 'Enter' | 'Undo'; ticketId: string | null }[] }).operations);
      return { boxOffice: server.state, rejected: [] };
    },
  });
  await page.goto(`/taquilla/${TOKEN}`);
  await expect(page.getByText('CD Vallobín').first()).toBeVisible();
  return { api, server };
}

const ticketButton = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Entra una persona con entrada ${name} `) });

test.describe('taquilla desde la puerta', () => {
  test('cada toque suma al momento y sale hacia la API con el identificador del móvil', async ({ page }) => {
    const { api, server } = await openDoor(page);

    await ticketButton(page, 'General').click();
    await ticketButton(page, 'General').click();
    await page.getByRole('button', { name: /^Entra una persona sin entrada/ }).click();

    await expect(ticketButton(page, 'General')).toHaveAccessibleName(/Lleva 2\.$/);
    await expect(page.getByText('Todo guardado')).toBeVisible();
    await expect(page.getByText(/10,00\s€/).first()).toBeVisible();

    const sent = api.callsTo('POST /api/box-office/:token/entries').flatMap((c) => (c.body as { operations: { kind: string; ticketId: string | null }[] }).operations);
    expect(sent.map((o) => [o.kind, o.ticketId])).toEqual([['Enter', 'general'], ['Enter', 'general'], ['Enter', null]]);
    const deviceId = (api.callsTo('POST /api/box-office/:token/entries')[0]!.body as { deviceId: string }).deviceId;
    expect(deviceId).toBe(api.callsTo('GET /api/box-office/:token')[0]!.query.get('deviceId'));
    expect(server.state.people).toBe(3);
  });

  test('«Deshacer» quita el último toque de este móvil', async ({ page }) => {
    const { server } = await openDoor(page);

    await ticketButton(page, 'Socio').click();
    await page.getByRole('button', { name: 'Deshacer: Socio' }).click();

    await expect(ticketButton(page, 'Socio')).toHaveAccessibleName(/Lleva 0\.$/);
    await expect(page.getByText('Todo guardado')).toBeVisible();
    expect(server.state.people).toBe(0);
  });

  test('sin cobertura guarda los toques y los manda solos al volver la conexión', async ({ page }) => {
    const { api, server } = await openDoor(page);

    await api.setOffline(true);
    await ticketButton(page, 'General').click();
    await expect(page.getByText('Sin conexión: 1 por mandar. Se mandan solas en cuanto vuelva.')).toBeVisible();
    await expect(ticketButton(page, 'General')).toHaveAccessibleName(/Lleva 1\.$/);
    expect(server.state.people).toBe(0);

    await api.setOffline(false);
    await expect(page.getByText('Todo guardado')).toBeVisible();
    expect(server.state.people).toBe(1);
  });

  test('un enlace de la puerta que ya no vale lo dice', async ({ page }) => {
    await mockApi(page, {
      'GET /api/box-office/:token': () => reply(404, { status: 404, detail: 'Este enlace de la puerta ya no vale: pide otro al club.' }),
    });

    await page.goto('/taquilla/CADUCADO');

    await expect(page.getByText('Este enlace de la puerta ya no vale: pide otro al club.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Entra una persona/ })).toHaveCount(0);
  });
});
