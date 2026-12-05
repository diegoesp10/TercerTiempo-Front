import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import InternalSheetTable from '@/components/sheet/InternalSheetTable.vue';
import { performance } from '@/test/factories';

const lines = [
  performance({ squadPlayerId: 'gk', playerName: 'Adrián Portero', position: 'Goalkeeper', matchShirtNumber: 1, saves: 4, rating: 7.2 }),
  performance({ squadPlayerId: 'fw', playerName: 'Marcos Díaz', position: 'Forward', matchShirtNumber: 9, goals: 2, shots: 5, shotsOnTarget: 3, yellowCards: 1, rating: 8.4 }),
  performance({ squadPlayerId: 'sub', playerName: 'Iván Suplente', position: 'Midfielder', matchShirtNumber: null, started: false, minutesPlayed: 15, redCard: true, rating: null }),
];

function render(props: Partial<InstanceType<typeof InternalSheetTable>['$props']> = {}) {
  return mount(InternalSheetTable, { props: { lines, sortKey: 'lineup', sortDesc: false, grouped: false, ...props } });
}

const tableRows = (wrapper: ReturnType<typeof render>) => wrapper.findAll('table tbody tr');
const cells = (row: ReturnType<ReturnType<typeof render>['find']>) => row.findAll('td').map((td) => td.text());

describe('acta interna en solo lectura', () => {
  it('una fila por jugador con su dorsal del acta oficial, minutos y todas las columnas', () => {
    const wrapper = render();
    const rows = tableRows(wrapper);

    expect(rows).toHaveLength(3);
    const marcos = cells(rows[1]!);
    expect(marcos[0]).toBe('9');
    expect(marcos[1]).toContain('Marcos Díaz');
    expect(marcos[1]).toContain('DEL');
    expect(marcos[3]).toBe('90');
    // Goles, asistencias, tiros y tiros a puerta: las primeras columnas de números.
    expect(marcos.slice(4, 8)).toEqual(['2', '0', '5', '3']);
    // Sin dorsal en el acta oficial, una raya.
    expect(cells(rows[2]!)[0]).toBe('—');
  });

  it('una cabecera por columna, y pulsarla pide ordenar por ella', async () => {
    const wrapper = render();
    const headers = wrapper.findAll('thead th');

    expect(headers).toHaveLength(13 + 7);
    await wrapper.find('thead button[title^="Goles:"]').trigger('click');
    await wrapper.find('thead button[title^="Minutos:"]').trigger('click');

    expect(wrapper.emitted('sort')).toEqual([['goals'], ['minutes']]);
  });

  it('las notas del técnico solo salen si llegan, con un botón para leerlas', () => {
    expect(render().text()).not.toContain('Notas');

    const withNote = render({ lines: [lines[0]!, { ...lines[1]!, notes: 'Muy buen partido, presionó arriba.' }] });

    expect(withNote.find('thead').text()).toContain('Notas');
    expect(withNote.find('button[aria-label="Leer la nota de Marcos Díaz"]').exists()).toBe(true);
    expect(withNote.find('button[aria-label="Leer la nota de Adrián Portero"]').exists()).toBe(false);
  });

  it('agrupada por puestos, con cuántos hay en cada uno', () => {
    const groupRows = render({ grouped: true }).findAll('tbody tr td[colspan]').map((td) => td.text());

    expect(groupRows).toEqual(['Porteros · 1', 'Centrocampistas · 1', 'Delanteros · 1']);
  });

  it('la línea de quien mira va resaltada', () => {
    const rows = tableRows(render({ ownLineId: 'fw' }));

    expect(rows[1]!.classes()).toContain('bg-brand-500/10');
    expect(rows[0]!.classes()).not.toContain('bg-brand-500/10');
  });

  it('las acciones que puso el vídeo llevan su aviso', () => {
    const wrapper = render({ lines: [{ ...lines[0]!, actionsFromVideo: true }] });

    expect(wrapper.find('table i[data-icon="video"]').exists()).toBe(true);
  });
});
