<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import OfficialSheetPanel from '@/components/sheet/OfficialSheetPanel.vue';
import SheetOpenBadge from '@/components/sheet/SheetOpenBadge.vue';
import MatchOfficialsPanel from '@/components/referees/MatchOfficialsPanel.vue';
import MatchVideos from '@/components/videos/MatchVideos.vue';
import RequestAccessModal from '@/components/passes/RequestAccessModal.vue';
import InternalSheetTable from '@/components/sheet/InternalSheetTable.vue';
import RatingInfo from '@/components/sheet/RatingInfo.vue';
import TeamMatchStatsCard from '@/components/sheet/TeamMatchStatsCard.vue';
import { sheetStatColumns, type SheetLineSortKey } from '@/components/sheet/internalSheet';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import GroupByPositionToggle from '@/components/ui/GroupByPositionToggle.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAsync } from '@/composables/useAsync';
import { useGroupByPosition } from '@/composables/usePositionGrouping';
import { useSort, type SortValue } from '@/composables/useSort';
import { useAuthStore } from '@/stores/auth';
import { useViewer } from '@/composables/useViewer';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { opponentOf } from '@/utils/crests';
import { awaitingResultHint, formatKickoff, matchDisplayLabels, matchDisplayStatus, opponentLabel, passPrice, visibilityLabels } from '@/utils/format';
import type { MatchSquadSheetDto, PerformanceDto } from '@/types/api';
import TeamName from '@/components/teams/TeamName.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';

const props = defineProps<{ matchId: string }>();
// La previa (lo jugado antes del partido) solo se descarga si se abre.
const MatchPreview = defineAsyncComponent(() => import('@/components/matches/MatchPreview.vue'));

const auth = useAuthStore();
const { signedIn } = useViewer();
const route = useRoute();
const router = useRouter();
const { data, loading, error, run } = useAsync(() => api.matches.get(props.matchId), { revalidate: true });

// El acta pública sin cerrar por el árbitro: lo dice el panel del acta cada vez que la lee (también cuando se cierra).
const sheetOpen = ref(false);
watch(() => props.matchId, () => { sheetOpen.value = false; });

// El técnico con licencia (la de su club o la individual) ve la previa de cualquier partido; la de los suyos ya la
// tiene en la vista de su equipo. Abierta de entrada si el partido está por jugar.
const accountLicense = useAccountLicense();
const previewChoice = ref<boolean | null>(null);
const showPreview = computed(() => previewChoice.value ?? data.value?.match.status !== 'Played');

// Solicitud de acceso a lo interno de un partido (acta interna y vídeo) de una plantilla abierta a solicitudes.
const requesting = ref<{ sheet: MatchSquadSheetDto; video: boolean } | null>(null);
const requested = ref(false);

function openRequest(squadId: string, video = false) {
  const sheet = data.value?.sheets.find((s) => s.squadId === squadId);
  if (sheet?.access?.canRequest) requesting.value = { sheet, video };
}

async function onRequested() {
  requested.value = true;
  await run();
}

// Plantillas cuyo vídeo privado se puede pedir desde aquí (abiertas a solicitudes y sin pase de vídeo todavía).
const requestableSquads = computed(() => data.value?.sheets.filter((s) => s.access?.canRequest && !s.access.videoPass).map((s) => s.squadId) ?? []);

// Quien gestiona uno de los dos equipos (su club o su cuerpo técnico) ve el partido como el cuerpo técnico: con la
// previa, el acta interna, el comparador y el vídeo. Si el club aún no tenía la plantilla de esa temporada, se abre.
// Con ?vista=visitante se queda aquí: así ve lo del rival que le hayan dado con un pase.
const asVisitor = computed(() => route.query.vista === 'visitante');
const opening = ref(false);
const openError = ref<string | null>(null);
watch(data, async (detail) => {
  if (!detail?.managedTeamId || asVisitor.value) return;
  opening.value = true;
  try {
    let squadId = detail.managedSquadId;
    if (!squadId) {
      squadId = (await api.clubs.openSquad(detail.managedTeamId, detail.match.id)).squadId;
      void auth.refreshAccount();
    }
    await router.replace({ name: 'sheet', params: { squadId, matchId: detail.match.id }, query: route.query });
  } catch (e) {
    openError.value = errorMessage(e);
    opening.value = false;
  }
}, { immediate: true });

// El acta interna se ve entera, con todas las columnas del editor del cuerpo técnico y sin poder tocarla: la ven sus
// jugadores, el administrador y quien tiene el pase del acta de ese equipo (Diego, 30-11). Las actas de los dos equipos
// comparten el orden: se ordenan todas las líneas juntas y cada tabla se queda con las suyas. `lineup` no tiene columna:
// es el orden del acta (titulares, minutos, dorsal) y el de partida.
interface EntryRow { entry: PerformanceDto; squadId: string; order: number }
const entryRows = computed<EntryRow[]>(() =>
  (data.value?.sheets ?? []).flatMap((s) => s.entries.map((entry) => ({ entry, squadId: s.squadId }))).map((row, order) => ({ ...row, order })));
const entryGetters = {
  lineup: (r: EntryRow) => r.order,
  dorsal: (r: EntryRow) => r.entry.matchShirtNumber,
  player: (r: EntryRow) => r.entry.playerName,
  started: (r: EntryRow) => Number(r.entry.started),
  minutes: (r: EntryRow) => r.entry.minutesPlayed,
  ...Object.fromEntries(sheetStatColumns.map((column) => [column.key, (r: EntryRow) => r.entry[column.key] ?? 0])),
  yellowCards: (r: EntryRow) => r.entry.yellowCards,
  redCard: (r: EntryRow) => Number(r.entry.redCard),
  rating: (r: EntryRow) => r.entry.rating,
} as Record<SheetLineSortKey, (r: EntryRow) => SortValue>;
const { sorted: sortedEntries, sortKey, sortDesc, sortBy } = useSort<EntryRow, SheetLineSortKey>(entryRows, entryGetters, 'lineup', {
  desc: false,
  ascendingFirst: ['lineup', 'dorsal', 'player'],
});
const entriesOf = (sheet: MatchSquadSheetDto) => sortedEntries.value.filter((r) => r.squadId === sheet.squadId).map((r) => r.entry);
// Como en el editor del acta: la misma casilla, recordada en este navegador para las dos.
const groupByPosition = useGroupByPosition('match-sheet');
const fromVideo = (sheet: MatchSquadSheetDto) => sheet.entries.some((e) => e.actionsFromVideo);
</script>

<template>
  <Spinner v-if="(loading && !data) || opening" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="data">
    <Alert v-if="openError" kind="error" class="mb-4">No se pudo abrir la vista del cuerpo técnico: {{ openError }}</Alert>
    <Alert v-if="asVisitor && data.managedSquadId" kind="info" class="mb-4">
      Estás viendo el partido como visitante: lo de tu rival que te hayan dado con un pase.
      <RouterLink :to="{ name: 'sheet', params: { squadId: data.managedSquadId, matchId: data.match.id } }" class="font-medium underline">Volver a la vista de tu equipo</RouterLink>
    </Alert>
    <div class="card">
      <!-- El título de la página para lectores de pantalla y buscadores: el marcador ya lo dice a la vista. -->
      <h1 class="sr-only">{{ data.match.homeTeam.name }} {{ data.match.status === 'Played' ? `${data.match.homeGoals}-${data.match.awayGoals}` : 'contra' }} {{ data.match.awayTeam.name }}</h1>
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          <strong v-if="data.competitionName" class="text-slate-700">{{ data.competitionName }}</strong>
          <template v-if="data.seasonLabel"> · temporada {{ data.seasonLabel }}</template>
          · Jornada {{ data.match.matchday }} · {{ formatKickoff(data.match.kickoffAt) }}<span v-if="data.match.venue"> · {{ data.match.venue }}</span>
        </span>
        <span class="flex flex-wrap items-center gap-1.5">
          <a v-if="sheetOpen" href="#acta-publica" class="max-w-full rounded-full" title="Ver el acta pública"><SheetOpenBadge long /></a>
          <Badge :tone="['Played', 'AwaitingResult'].includes(matchDisplayStatus(data.match)) ? 'slate' : 'blue'" :title="matchDisplayStatus(data.match) === 'AwaitingResult' ? awaitingResultHint : undefined">{{ matchDisplayLabels[matchDisplayStatus(data.match)] }}</Badge>
        </span>
      </div>
      <div class="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-center">
        <RouterLink :to="{ name: 'team', params: { teamId: data.match.homeTeam.id } }" class="flex min-w-0 flex-col items-center gap-2 break-words text-sm font-semibold text-slate-900 hover:text-accent-400 sm:text-lg">
          <TeamCrest :src="data.match.homeTeam.crestUrl" :name="data.match.homeTeam.name" :short-name="data.match.homeTeam.shortName" size="lg" />
          {{ data.match.homeTeam.name }}
        </RouterLink>
        <div class="text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">
          <template v-if="data.match.status === 'Played'">{{ data.match.homeGoals }} - {{ data.match.awayGoals }}</template>
          <span v-else class="text-slate-400">vs</span>
        </div>
        <RouterLink :to="{ name: 'team', params: { teamId: data.match.awayTeam.id } }" class="flex min-w-0 flex-col items-center gap-2 break-words text-sm font-semibold text-slate-900 hover:text-accent-400 sm:text-lg">
          <TeamCrest :src="data.match.awayTeam.crestUrl" :name="data.match.awayTeam.name" :short-name="data.match.awayTeam.shortName" size="lg" />
          {{ data.match.awayTeam.name }}
        </RouterLink>
      </div>
    </div>

    <div id="acta-publica" class="mt-6 scroll-mt-24">
      <OfficialSheetPanel :match-id="data.match.id" :match="data.match" :highlight-team-id="data.managedTeamId" @refreshed="(sheet) => (sheetOpen = sheet.status === 'Provisional')" />
    </div>

    <section v-if="auth.isCoach && !data.managedSquadId" class="mt-6">
      <template v-if="accountLicense.accountLicensed.value">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 text-lg font-semibold text-slate-900"><Icon icon="chart-line" class="h-4 w-4 text-brand-500" />Previa del partido</h2>
          <button type="button" class="btn-ghost btn-sm" :aria-expanded="showPreview" @click="previewChoice = !showPreview">
            {{ showPreview ? 'Ocultar' : 'Ver la previa' }}<Icon icon="chevron-down" class="ml-1 h-3 w-3 transition" :class="showPreview ? 'rotate-180' : ''" />
          </button>
        </div>
        <MatchPreview v-if="showPreview" :match-id="data.match.id" />
        <p v-else class="text-sm text-slate-500">Probabilidades, forma de los dos equipos, precedentes y jugadores en forma, con lo jugado antes del partido.</p>
      </template>
      <p v-else-if="accountLicense.locked.value" class="card text-sm text-slate-600">
        <Icon icon="lock" class="mr-1.5 h-3.5 w-3.5 text-warning" />La previa de cualquier partido (forma, precedentes y jugadores en forma) va con tu licencia de entrenador.
        <RouterLink :to="{ name: 'licenses' }" class="font-medium text-accent-400 hover:underline">Ver mi licencia</RouterLink>
      </p>
    </section>

    <!-- El equipo arbitral y las notas de los dos equipos son públicos; se puntúa desde la vista del cuerpo técnico. -->
    <div v-if="data.match.status === 'Played'" class="mt-6">
      <MatchOfficialsPanel :match-id="data.match.id" />
    </div>

    <!-- El vídeo se sube desde el acta interna del equipo y solo existe cuando ya se ha jugado. -->
    <div v-if="data.match.status === 'Played'" class="mt-6">
      <MatchVideos :match-id="data.match.id" :requestable="requestableSquads" @request="openRequest($event, true)" />
    </div>

    <Alert v-if="data.sheets.length === 0" kind="info" class="mt-6 leading-relaxed">
      Ninguno de los dos equipos tiene todavía plantilla en Tercer Tiempo, así que no hay actas internas que mostrar. El acta pública de la federación sí se puede consultar.
    </Alert>

    <Alert v-if="requested" kind="success" class="mt-6">
      Solicitud enviada. Cuando el club la apruebe tendrás el pase en <RouterLink :to="{ path: '/mis-pases', query: { tab: 'por-canjear' } }" class="font-medium underline">Mis pases</RouterLink>, en «Por canjear».
    </Alert>

    <section v-for="sheet in data.sheets" :key="sheet.squadId" class="card mt-6">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 class="min-w-0 font-semibold text-slate-900">
          Acta interna de <TeamName :name="sheet.teamName" :team-id="sheet.teamId" size="sm" />
          <Badge v-if="!sheet.insider && sheet.access?.sheetPass" tone="green" class="ml-2"><Icon icon="ticket" class="mr-1 h-3 w-3" />Con tu pase</Badge>
          <Badge v-else :tone="sheet.visibility === 'Public' ? 'green' : 'slate'" class="ml-2">{{ visibilityLabels[sheet.visibility] }}</Badge>
        </h2>
        <div class="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <RouterLink v-if="sheet.visible && sheet.insider" :to="{ name: 'squad', params: { squadId: sheet.squadId } }" class="text-accent-400 hover:underline">Ver plantilla</RouterLink>
          <RouterLink
            v-if="data.managedSquadId === sheet.squadId && data.match.status === 'Played'"
            :to="{ name: 'sheet', params: { squadId: sheet.squadId, matchId: data.match.id }, query: { tab: 'interna' } }"
            class="font-medium text-accent-400 hover:underline"
          >
            Editar acta
          </RouterLink>
          <RouterLink
            v-if="sheet.visible && sheet.insider"
            :to="{ name: 'sheet', params: { squadId: sheet.squadId, matchId: data.match.id }, query: { tab: 'comparador' } }"
            class="text-accent-400 hover:underline"
          >
            Comparar con el acta pública
          </RouterLink>
        </div>
      </div>

      <p v-if="!sheet.visible && sheet.insider" class="text-sm text-slate-500">
        El equipo no tiene la licencia vigente: su acta interna no está disponible hasta que el club la renueve.
      </p>
      <div v-else-if="!sheet.visible && sheet.access" class="space-y-2 text-sm text-slate-600">
        <p v-if="sheet.access.sheetPass">
          Tienes un pase de esta acta, pero el equipo no tiene la licencia vigente: volverás a verla cuando el club la renueve.
        </p>
        <template v-else-if="sheet.access.readyPassCode">
          <p>
            El club ha aprobado tu solicitud. Canjea tu pase
            (<strong class="text-slate-900">{{ passPrice(sheet.access.readyPassPriceCents ?? 0, sheet.access.currency) }}</strong>) para verlo aquí.
          </p>
          <RouterLink :to="{ name: 'pass', params: { code: sheet.access.readyPassCode } }" class="btn-primary btn-sm">
            <Icon icon="ticket" class="mr-1.5 h-3 w-3" />Canjear el pase
          </RouterLink>
        </template>
        <p v-else-if="sheet.access.requestStatus === 'Pending'">
          <Icon icon="hourglass-half" class="mr-1 h-3.5 w-3.5 text-warning" />Tu solicitud está pendiente: el club todavía no la ha decidido.
          <RouterLink :to="{ path: '/mis-pases', query: { tab: 'solicitudes' } }" class="font-medium text-accent-400 hover:underline">Ver mis solicitudes</RouterLink>
        </p>
        <template v-else-if="sheet.access.canRequest">
          <p>
            <Icon icon="lock" class="mr-1 h-3.5 w-3.5 text-slate-400" />Acta interna privada. El club da acceso a este partido:
            acta interna <strong class="text-slate-900">{{ passPrice(sheet.access.sheetPriceCents, sheet.access.currency) }}</strong>
            <template v-if="sheet.access.hasVideo"> · vídeo <strong class="text-slate-900">{{ passPrice(sheet.access.videoPriceCents, sheet.access.currency) }}</strong></template>.
          </p>
          <p v-if="sheet.access.requestStatus === 'Rejected'" class="text-xs text-slate-500">El club rechazó tu última solicitud; puedes volver a pedirlo.</p>
          <button v-if="signedIn" type="button" class="btn-primary btn-sm" @click="openRequest(sheet.squadId)">
            <Icon icon="ticket" class="mr-1.5 h-3 w-3" />Solicitar acceso
          </button>
          <p v-else><RouterLink to="/login" class="font-medium text-accent-400 hover:underline">Entra con tu cuenta</RouterLink> para solicitarlo.</p>
        </template>
        <p v-else>Acta privada: solo su club, su cuerpo técnico y sus jugadores vinculados pueden verla.</p>
        <p v-if="signedIn && !sheet.access.sheetPass" class="text-xs text-slate-500">
          ¿El club te ha dado un código? <RouterLink :to="{ name: 'pass' }" class="font-medium text-accent-400 hover:underline">Canjéalo aquí</RouterLink>.
        </p>
      </div>
      <p v-else-if="!sheet.visible" class="text-sm text-slate-500">
        Acta privada: solo su club, su cuerpo técnico y sus jugadores vinculados pueden verla.
      </p>

      <template v-else>
        <p v-if="sheet.entries.length === 0" class="text-sm text-slate-500">El cuerpo técnico todavía no ha registrado el acta de este partido.</p>
        <template v-else>
          <div class="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p class="min-w-0 flex-1 basis-60 text-xs text-slate-500">
              {{ sheet.entries.length === 1 ? '1 jugador' : `${sheet.entries.length} jugadores` }} en el acta.
              <template v-if="!sheet.insider">Con tu pase la ves entera, como el cuerpo técnico pero sin poder cambiarla; sus notas son privadas.</template>
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <RatingInfo />
              <GroupByPositionToggle v-model="groupByPosition" />
            </div>
          </div>
          <InternalSheetTable
            :lines="entriesOf(sheet)"
            :sort-key="sortKey"
            :sort-desc="sortDesc"
            :grouped="groupByPosition"
            :own-line-id="auth.playerSquad?.squadPlayerId ?? null"
            :note-context="`Jornada ${data.match.matchday} · ${opponentLabel(data.match, sheet.teamId)}`"
            @sort="sortBy"
          />
          <p class="content-note mt-3">
            Dorsal, el del acta oficial · Tit = titular (T, con la franja verde) o suplente (S, la fila sombreada) · Min minutos · G goles ·
            A asistencias de gol · T tiros · TP tiros a puerta · PasC pases completados · PasI pases intentados · Pér pérdidas de balón ·
            Rec recuperaciones · Desp despejes · Ent entradas · Int intercepciones · Par paradas · F faltas · TA amarillas · TR roja.
            <template v-if="fromVideo(sheet)">
              Las acciones con <Icon icon="video" class="text-2xs text-warning" /> las puso el vídeo y aún no cuentan en la nota: cuentan cuando el cuerpo técnico guarda el acta.
            </template>
          </p>
        </template>

        <!-- Datos del equipo: con el acta y, para quien tiene el pase, sin las notas del partido del cuerpo técnico -->
        <TeamMatchStatsCard
          v-if="data.match.status === 'Played' && (sheet.teamStats || sheet.entries.length > 0)"
          embedded
          :hide-notes="!sheet.insider"
          class="mt-6 border-t border-line pt-5"
          :squad-id="sheet.squadId"
          :match-id="data.match.id"
          :stats="sheet.teamStats"
          :can-edit="false"
          :team-name="sheet.teamName"
          :team-crest-url="(data.match.homeTeam.id === sheet.teamId ? data.match.homeTeam : data.match.awayTeam).crestUrl"
          :opponent-name="opponentOf(data.match, sheet.teamId).name"
          :opponent-crest-url="opponentOf(data.match, sheet.teamId).crestUrl"
        />
      </template>
    </section>

    <RequestAccessModal
      v-if="requesting?.sheet.access"
      :open="requesting !== null"
      :squad-id="requesting.sheet.squadId"
      :match-id="data.match.id"
      :team-name="requesting.sheet.teamName"
      :access="requesting.sheet.access"
      :prefer-video="requesting.video"
      @close="requesting = null"
      @requested="onRequested"
    />
  </template>
</template>
