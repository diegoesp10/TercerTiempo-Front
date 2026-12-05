import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import TrainingSessionModal from '@/components/trainings/TrainingSessionModal.vue';
import { useAlertsStore } from '@/stores/alerts';
import type { TrainingAttendanceDto, TrainingSessionDto } from '@/types/api';

const line = (id: string, name: string, overrides: Partial<TrainingAttendanceDto> = {}): TrainingAttendanceDto => ({
  squadPlayerId: id, trialPlayerId: null, playerName: name, shirtNumber: null, linked: true, trial: false, status: 'Expected', reason: null,
  updatedAt: '2099-12-09T10:00:00Z', warned: false, injured: false, injury: null, respondedAt: null, ...overrides,
});

// 18 de la plantilla: 2 lesionados, 9 han contestado y 7 de ellos van; uno viene a prueba.
const session = (overrides: Partial<TrainingSessionDto> = {}): TrainingSessionDto => ({
  id: 's1', squadId: 'squad-1', seriesId: null, kind: 'Season', kindLabel: 'Entrenamiento', title: 'Táctico', startsAt: '2099-12-10T19:00:00+01:00',
  endsAt: '2099-12-10T20:30:00+01:00', durationMinutes: 90, location: null, notes: null, plannedMinutes: 0, started: false, finished: false, items: [],
  attendance: [], counts: { expected: 14, willMiss: 2, attended: 0, missed: 0, injured: 2, players: 18, answered: 9, confirmed: 7, trials: 1 },
  canEdit: false, mine: null, canSupervise: false, ...overrides,
});

async function render(dto: TrainingSessionDto) {
  vi.spyOn(api.trainings, 'get').mockResolvedValue(dto);
  const wrapper = mount(TrainingSessionModal, {
    props: { open: true, squadId: 'squad-1', sessionId: dto.id, library: [], catalog: null, photos: {}, trialPlayers: [] },
    global: { stubs: { teleport: true } },
  });
  await flushPromises();
  return wrapper;
}

// El texto de un recuadro del resumen, trozo a trozo: «9 / 16 Han contestado».
const tile = (wrapper: Awaited<ReturnType<typeof render>>, key: string) =>
  wrapper.get(`[data-test="summary-${key}"]`).findAll('span').filter((s) => !s.find('span').exists()).map((s) => s.text()).join(' ');
const button = (wrapper: Awaited<ReturnType<typeof render>>, text: string) => wrapper.findAll('button').find((b) => b.text() === text);

beforeEach(() => {
  setActivePinia(createPinia());
  vi.spyOn(useAlertsStore(), 'load').mockResolvedValue();
});

describe('Entrenamiento de la semana, visto por el jugador', () => {
  const mine = line('p1', 'Pelayo Fernández');
  const asPlayer = (overrides: Partial<TrainingSessionDto> = {}) => session({ mine, attendance: [mine], ...overrides });

  it('ve solo lo suyo y el resumen de la plantilla, sin la lista de sus compañeros', async () => {
    const wrapper = await render(asPlayer());

    expect(wrapper.find('[data-test="my-attendance"]').text()).toContain('Asistencia pendiente');
    expect(wrapper.find('ul.divide-y').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Agrupar');
    expect(wrapper.text()).not.toContain('cuentan con venir');
    expect(tile(wrapper, 'players')).toBe('18 Jugadores');
    expect(tile(wrapper, 'answered')).toBe('9 / 16 Han contestado');
    expect(tile(wrapper, 'confirmed')).toBe('7 Van');
    expect(tile(wrapper, 'injured')).toBe('2 Lesionados');
    expect(tile(wrapper, 'trials')).toBe('1 A prueba');
  });

  it('dice que va con un toque y queda confirmado', async () => {
    const wrapper = await render(asPlayer());
    const confirmed = { ...mine, respondedAt: '2099-12-09T18:00:00Z' };
    const report = vi.spyOn(api.trainings, 'reportAbsence').mockResolvedValue(asPlayer({ mine: confirmed, attendance: [confirmed] }));

    await button(wrapper, 'Voy')!.trigger('click');
    await flushPromises();

    expect(report).toHaveBeenCalledWith('s1', false, null);
    expect(wrapper.find('[data-test="my-attendance"]').text()).toContain('Asistencia confirmada');
    expect(button(wrapper, 'Voy')).toBeUndefined();
    expect(button(wrapper, 'No podré ir')).toBeDefined();
  });

  it('si no podrá ir, lo dice con su motivo', async () => {
    const wrapper = await render(asPlayer());
    const missing = { ...mine, status: 'WillMiss' as const, reason: 'Trabajo', respondedAt: '2099-12-09T18:00:00Z' };
    const report = vi.spyOn(api.trainings, 'reportAbsence').mockResolvedValue(asPlayer({ mine: missing, attendance: [missing] }));

    await button(wrapper, 'No podré ir')!.trigger('click');
    await wrapper.find('[data-test="my-attendance"] input').setValue('Trabajo');
    await wrapper.find('[data-test="my-attendance"] form').trigger('submit');
    await flushPromises();

    expect(report).toHaveBeenCalledWith('s1', true, 'Trabajo');
    expect(wrapper.find('[data-test="my-attendance"]').text()).toContain('Falta avisada');
    expect(wrapper.find('[data-test="my-attendance"]').text()).toContain('Trabajo');
    expect(button(wrapper, 'Al final sí voy')).toBeDefined();
  });

  it('lesionado, solo ve su lesión: no tiene que contestar', async () => {
    const hurt = line('p1', 'Pelayo Fernández', { injured: true });
    const wrapper = await render(asPlayer({ mine: hurt, attendance: [hurt] }));

    expect(wrapper.find('[data-test="my-attendance"]').text()).toContain('Estás lesionado');
    expect(button(wrapper, 'Voy')).toBeUndefined();
    expect(button(wrapper, 'No podré ir')).toBeUndefined();
  });
});

describe('Entrenamiento de la semana, visto por el cuerpo técnico y el club', () => {
  const attendance = [
    line('p1', 'Pelayo Fernández', { respondedAt: '2099-12-09T18:00:00Z' }),
    line('p2', 'Nel Suárez', { status: 'WillMiss', reason: 'Examen', respondedAt: '2099-12-09T19:00:00Z' }),
    line('p3', 'Xuan Menéndez'),
  ];

  it('el cuerpo técnico ve la lista entera, con el doble check de quien ha contestado, y el resumen', async () => {
    const wrapper = await render(session({ canEdit: true, canSupervise: true, attendance }));

    const text = wrapper.text();
    expect(text).toContain('Pelayo Fernández');
    expect(text).toContain('Nel Suárez');
    expect(text).toContain('Xuan Menéndez');
    expect(text).toContain('Guardar asistencia');
    expect(text).toContain('14 cuentan con venir');
    expect(wrapper.findAll('[data-test="answered"]')).toHaveLength(2);
    expect(tile(wrapper, 'answered')).toBe('9 / 16 Han contestado');
    expect(wrapper.find('[data-test="my-attendance"]').exists()).toBe(false);
  });

  it('el club la consulta igual, sin poder pasar lista', async () => {
    const wrapper = await render(session({ canSupervise: true, attendance }));

    expect(wrapper.text()).toContain('Nel Suárez');
    expect(wrapper.text()).toContain('Examen');
    expect(wrapper.text()).not.toContain('Guardar asistencia');
    expect(button(wrapper, 'Voy')).toBeUndefined();
  });

  it('acabada la sesión, el resumen habla en pasado', async () => {
    const wrapper = await render(session({ canEdit: true, canSupervise: true, attendance, started: true, finished: true }));

    expect(tile(wrapper, 'answered')).toBe('9 / 16 Contestaron');
    expect(tile(wrapper, 'confirmed')).toBe('7 Confirmaron');
  });
});
