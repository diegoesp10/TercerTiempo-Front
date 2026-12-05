import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CallUpReviewModal, { type ReviewGroup, type ReviewPlayer } from '@/components/trainings/CallUpReviewModal.vue';
import { match, team } from '@/test/factories';

const player = (id: string, name: string, overrides: Partial<ReviewPlayer> = {}): ReviewPlayer => ({ id, name, shirtNumber: null, photoUrl: null, linked: true, ...overrides });

const groups: ReviewGroup[] = [
  { key: 'gk', label: 'Porteros', short: 'POR', players: [player('p1', 'Adrián')], total: 2 },
  { key: 'df', label: 'Defensas', short: 'DEF', players: [player('p2', 'Bruno'), player('p3', 'Carlos', { linked: false })], total: 6 },
  { key: 'fw', label: 'Delanteros', short: 'DEL', players: [], total: 3 },
];
const home = team({ id: 'home', name: 'CD Vallobín' });
const away = team({ id: 'away', name: 'Real Titánico' });
const game = match({ matchday: 13, homeTeam: home, awayTeam: away, kickoffAt: '2026-12-13T12:00:00+01:00' });

function render(props: Record<string, unknown> = {}) {
  return mount(CallUpReviewModal, {
    props: {
      open: true, busy: false, update: false, match: game, teamId: 'home', meetAt: '2026-12-13T10:30:00+01:00', ground: null, place: 'Campo de La Florida',
      notes: 'Traed las dos equipaciones', groups, notCalled: [player('p4', 'Dani', { injured: true }), player('p5', 'Eloy', { suspended: true })], changes: null, size: null,
      ...props,
    },
    global: { stubs: { teleport: true } },
  });
}

const sendButton = (wrapper: ReturnType<typeof render>) => wrapper.findAll('button').find((b) => b.text().includes('Enviar') || b.text().includes('Guardar'))!;

describe('repaso de la convocatoria antes de enviarla', () => {
  it('el partido, la cita y cuánto antes es', () => {
    const text = render().text();

    expect(text).toContain('Repasa la convocatoria');
    expect(text).toContain('Jornada 13');
    expect(text).toContain('Real Titánico');
    expect(text).toContain('1 h 30 min antes del partido');
    expect(text).toContain('Campo de La Florida');
    expect(text).toContain('Traed las dos equipaciones');
  });

  it('cuántos van de cada puesto y quién se queda fuera y por qué', () => {
    const wrapper = render();
    const text = wrapper.text();

    expect(text).toContain('3 convocados');
    expect(text).toContain('POR1/2');
    expect(text).toContain('DEL0/3');
    expect(text).toContain('No convocados · 2');
    expect(text).toContain('Dani (lesionado)');
    expect(text).toContain('Eloy (sancionado)');
  });

  it('avisa de quién no tiene cuenta (no le llega el aviso)', () => {
    expect(render().text()).toContain('Carlos no tiene cuenta en la app: no les llega el aviso');
  });

  it('si no llega a los que se convocan, lo avisa y lo dice en el botón', () => {
    const wrapper = render({ size: 5 });

    expect(wrapper.text()).toContain('Faltan 2 para llegar a 5');
    expect(sendButton(wrapper).text()).toBe('Enviar con 3 de 5');
  });

  it('sin hora de cita ni lugar, lo marca', () => {
    const text = render({ meetAt: null, place: null }).text();

    expect(text).toContain('Sin hora de cita');
    expect(text).toContain('Sin lugar');
  });

  it('al cambiar una ya enviada: quién entra y quién sale', () => {
    const wrapper = render({ update: true, changes: { entering: ['p2'], leaving: ['p4'], meetChanged: false } });
    const text = wrapper.text();

    expect(text).toContain('Repasa los cambios');
    expect(text).toContain('Entra');
    expect(text).toContain('Dani (sale)');
    expect(text).toContain('Solo se avisa a los que entran o salen');
    expect(sendButton(wrapper).text()).toBe('Guardar y avisar');
  });

  it('sin cambios de gente ni de cita, se guarda sin avisar a nadie', () => {
    expect(render({ update: true, changes: { entering: [], leaving: [], meetChanged: false } }).text()).toContain('se guarda sin avisar a nadie');
  });

  it('confirmar envía; mientras se envía, no se puede pulsar otra vez', async () => {
    const wrapper = render();
    await sendButton(wrapper).trigger('click');
    expect(wrapper.emitted('confirm')).toHaveLength(1);

    const busy = render({ busy: true });
    expect(sendButton(busy).attributes('disabled')).toBeDefined();
    expect(sendButton(busy).attributes('aria-busy')).toBe('true');
  });
});
