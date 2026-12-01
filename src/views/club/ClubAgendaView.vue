<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import AgendaList from '@/components/trainings/AgendaList.vue';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { useAsync } from '@/composables/useAsync';
import { useAuthStore } from '@/stores/auth';
import type { MatchDto, TrainingSummaryDto } from '@/types/api';
import type { AgendaCalendarItem, AgendaTeamRef, ClubAgendaDto, ClubAgendaTeamDto } from '@/types/clubAgenda';
import { toDateKey } from '@/utils/format';

// El calendario (FullCalendar) va en su propio trozo, como en la agenda de la plantilla.
const TrainingCalendar = defineAsyncComponent({
  loader: () => import('@/components/trainings/TrainingCalendar.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton h-96 rounded-xl sm:h-[39.5rem]', role: 'status', 'aria-label': 'Cargando el calendario…' }) },
  delay: 0,
});

/**
 * La agenda de todo el club: los entrenamientos y partidos de las plantillas de todos sus equipos en un solo calendario,
 * cada uno con el escudo de su equipo. La prepara el cuerpo técnico de cada equipo; el club la consulta. Al pulsar algo se
 * abre en la agenda de su plantilla (el entrenamiento) o en su convocatoria (el partido).
 */
const auth = useAuthStore();
const router = useRouter();

// Sin la licencia del club vigente no se ve (nada se borra): en vez del error, el camino a renovarla.
const LICENSE_REQUIRED = 'club_agenda.license_required';
const needsLicense = ref(false);
function noteLicense(e: unknown) {
  if (e instanceof ApiError && e.code === LICENSE_REQUIRED) needsLicense.value = true;
}

function shiftDays(days: number, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date;
}

// «Lo próximo»: de ayer a cinco semanas vista, sea cual sea el tramo del calendario.
const upcoming = useAsync(
  async () => {
    try {
      return await api.clubAgenda.get(toDateKey(shiftDays(-1)), toDateKey(shiftDays(35)));
    } catch (e) {
      noteLicense(e);
      throw e;
    }
  },
  { immediate: auth.isClub, redirectOnError: false },
);

// El tramo que enseña el calendario: se pide cada vez que cambia, y una respuesta vieja no pisa a la nueva.
const shown = ref<ClubAgendaDto | null>(null);
const calendarLoading = ref(false);
const calendarError = ref<string | null>(null);
let latest = 0;
async function onRange(range: { from: string; to: string }) {
  if (!auth.isClub) return;
  const call = ++latest;
  calendarLoading.value = true;
  try {
    const data = await api.clubAgenda.get(range.from, range.to);
    if (call !== latest) return;
    shown.value = data;
    calendarError.value = null;
  } catch (e) {
    if (call !== latest) return;
    noteLicense(e);
    calendarError.value = errorMessage(e);
  } finally {
    if (call === latest) calendarLoading.value = false;
  }
}

// Filtro por equipo, en el navegador: la agenda ya viene con todos.
const teams = computed(() => shown.value?.teams ?? upcoming.data.value?.teams ?? []);
const withoutSquad = computed(() => teams.value.filter((t) => !t.squadId));
const teamFilter = ref<string>('');
const teamOptions = computed(() => [
  { value: '', label: 'Todos', title: 'Los eventos de todos los equipos del club' },
  ...teams.value
    .filter((t) => t.squadId)
    .map((t) => ({ value: t.teamId, label: t.teamName })),
]);

// Etiqueta de cada equipo en el calendario: el primer equipo y sus filiales suelen compartir abreviatura y escudo, así
// que a la abreviatura repetida se le añade la letra del filial («CAU» y «CAU B»); si ni así se distinguen, el nombre.
const FILIAL_SUFFIX = /[‘'"«]\s*([\p{L}\d]{1,3})\s*[’'"»]\s*$|\s([B-Z])$/u;
const tags = computed(() => {
  const list = teams.value;
  const base = (t: ClubAgendaTeamDto) => t.teamShortName || t.teamName;
  const repeated = (value: string, of: (t: ClubAgendaTeamDto) => string) => list.filter((t) => of(t) === value).length > 1;
  const withSuffix = (t: ClubAgendaTeamDto) => {
    if (!repeated(base(t), base)) return base(t);
    const match = FILIAL_SUFFIX.exec(t.teamName);
    return match ? `${base(t)} ${match[1] ?? match[2]}` : base(t);
  };
  return new Map(list.map((t) => [t.teamId, repeated(withSuffix(t), withSuffix) ? t.teamName : withSuffix(t)]));
});

function toItems(agenda: ClubAgendaDto | null): AgendaCalendarItem[] {
  if (!agenda) return [];
  const refs = new Map<string, AgendaTeamRef>(
    agenda.teams
      .filter((t) => t.squadId)
      .map((t) => [t.teamId, { teamId: t.teamId, squadId: t.squadId!, name: t.teamName, shortName: tags.value.get(t.teamId) ?? t.teamShortName, crestUrl: t.crestUrl }]),
  );
  return agenda.items
    .filter((i) => !teamFilter.value || i.teamId === teamFilter.value)
    .map((i) => ({ ...i.event, team: refs.get(i.teamId) ?? { teamId: i.teamId, squadId: i.squadId, name: '', shortName: '', crestUrl: null } }));
}

const calendarItems = computed(() => toItems(shown.value));
// Lo último ya realizado (como referencia) y lo que queda.
const next = computed(() => {
  const list = toItems(upcoming.data.value);
  return [...list.filter((i) => i.done).slice(-1), ...list.filter((i) => !i.done).slice(0, 8)];
});

const error = computed(() => (needsLicense.value ? null : calendarError.value ?? upcoming.error.value));
const licenseMessage = computed(() => calendarError.value ?? upcoming.error.value);

// El entrenamiento, en la agenda de su plantilla con la sesión abierta; el partido, en su convocatoria.
function openTraining(session: TrainingSummaryDto) {
  void router.push({ name: 'squad-trainings', params: { squadId: session.squadId }, query: { sesion: session.id } });
}
function openMatch(match: MatchDto, item: AgendaCalendarItem) {
  if (!item.team) return;
  void router.push({ name: 'sheet', params: { squadId: item.team.squadId, matchId: match.id }, query: { tab: 'convocatoria' } });
}
</script>

<template>
  <div>
    <PageHeader
      title="Agenda del club"
      subtitle="Los entrenamientos y partidos de todos tus equipos en un solo calendario. Los prepara el cuerpo técnico de cada equipo; tú los consultas."
    />

    <Alert v-if="!auth.isClub" kind="warning">La agenda de todo el club es de la cuenta del club. La de tu equipo está en su plantilla.</Alert>

    <template v-else>
      <Alert v-if="needsLicense" kind="warning" class="mb-4">
        {{ licenseMessage }}
        <RouterLink :to="{ name: 'licenses' }" class="mt-2 block font-medium underline">Renovar la licencia del club</RouterLink>
      </Alert>
      <template v-else>
        <Alert v-if="error" kind="error" class="mb-4">{{ error }}</Alert>

        <section v-if="teamOptions.length > 2" class="card mb-4 space-y-2">
          <ChoiceToggle v-model="teamFilter" :options="teamOptions" label="Equipo" />
          <p v-if="withoutSquad.length" class="text-xs text-slate-500">
            Sin plantilla abierta esta temporada (sin agenda): {{ withoutSquad.map((t) => t.teamName).join(', ') }}.
          </p>
        </section>
        <Alert v-else-if="withoutSquad.length" kind="info" class="mb-4">
          Sin plantilla abierta esta temporada (sin agenda): {{ withoutSquad.map((t) => t.teamName).join(', ') }}.
        </Alert>

        <!-- min-w-0 en las dos columnas: sin él, las pestañas del calendario ensanchan la columna en un móvil estrecho. -->
        <div class="grid gap-6 xl:grid-cols-[1fr_20rem]">
          <div class="min-w-0" :class="calendarLoading ? 'is-refreshing' : ''">
            <TrainingCalendar :items="calendarItems" @select="openTraining" @match="openMatch" @range="onRange" />
            <p class="mt-1 text-xs text-slate-500">Cada evento lleva la etiqueta de su equipo. Pulsa un entrenamiento para ver sus ejercicios y la asistencia en la agenda de su plantilla, o un partido para ver su convocatoria.</p>
          </div>

          <aside class="min-w-0">
            <h3 class="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Lo próximo</h3>
            <p class="mb-2 text-xs text-slate-500">De todos los equipos, por orden, con lo último ya realizado delante.</p>
            <p v-if="upcoming.loading.value && !upcoming.data.value" class="text-sm text-slate-500">Cargando…</p>
            <p v-else-if="next.length === 0" class="text-sm text-slate-500">Nada en las próximas semanas.</p>
            <AgendaList v-else :items="next" can-manage readonly @training="openTraining" />
          </aside>
        </div>
      </template>
    </template>
  </div>
</template>
