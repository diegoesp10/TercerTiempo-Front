<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import FitBox from '@/components/ui/FitBox.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import type { SelectOption } from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import SortPicker from '@/components/ui/SortPicker.vue';
import Spinner from '@/components/ui/Spinner.vue';
import StatCard from '@/components/ui/StatCard.vue';
import TeamName from '@/components/teams/TeamName.vue';
import StorageMeter from '@/components/licensing/StorageMeter.vue';
import StoragePacksEditor from '@/components/licensing/StoragePacksEditor.vue';
import { storageLevel } from '@/components/licensing/plans';
import { useSort } from '@/composables/useSort';
import { useAuthStore } from '@/stores/auth';
import type {
  ClubLicenseDto,
  ClubStorageCheckDto,
  ClubStorageReportDto,
  ClubStorageTeamDto,
  ClubStorageVideoDto,
  LicensingCatalogDto,
  VideoStatus,
} from '@/types/api';
import { formatDate, formatKickoff, formatStorage, storagePacksLabel, videoPartLabels, videoStatusLabels, type Tone } from '@/utils/format';

/**
 * Espacio de vídeo del club (solo la cuenta del club): lo que incluye la licencia más las ampliaciones, lo que ocupa cada
 * equipo y cada partido, lo que reservan las subidas en curso y la comprobación con el almacén. Desde aquí se amplía; los
 * vídeos los borra el cuerpo técnico desde el partido (el club consulta las plantillas, no escribe en ellas).
 */
const auth = useAuthStore();

const report = shallowRef<ClubStorageReportDto | null>(null);
const license = ref<ClubLicenseDto | null>(null);
const catalog = shallowRef<LicensingCatalogDto | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [storage, status] = await Promise.all([api.videos.clubStorage(), api.licensing.status()]);
    report.value = storage;
    catalog.value = status.catalog;
    license.value = status.licenses[0] ?? null;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
watch(() => auth.isClub, (isClub) => { if (isClub) void load(); else loading.value = false; }, { immediate: true });

const summary = computed(() => report.value?.summary ?? null);
const videos = computed(() => report.value?.videos ?? []);
const uploads = computed(() => report.value?.uploads ?? []);
const uploadingBytes = computed(() => uploads.value.reduce((sum, u) => sum + u.sizeBytes, 0));
const savedBytes = computed(() => videos.value.reduce((sum, v) => sum + (v.originalSizeBytes ? Math.max(0, v.originalSizeBytes - v.sizeBytes) : 0), 0));
const teamsWithVideos = computed(() => (report.value?.teams ?? []).filter((t) => t.videos > 0).length);
// Al pasar del 80 % y del 95 % la API avisa al club en la campanita; aquí se ve lo mismo mientras dure.
const level = computed(() => (summary.value ? storageLevel(summary.value) : 0));
const usedPercent = computed(() => (summary.value && summary.value.limitBytes > 0 ? Math.floor((summary.value.usedBytes * 100) / summary.value.limitBytes) : 0));

function onStorageChanged(updated: ClubLicenseDto, message: string) {
  license.value = updated;
  notice.value = message;
  if (report.value) report.value = { ...report.value, summary: updated.storage };
}

// --- Comprobación con el almacén: lo que ocupa de verdad cada equipo

const checking = ref(false);
const check = shallowRef<ClubStorageCheckDto | null>(null);
const checkError = ref<string | null>(null);

async function runCheck() {
  checking.value = true;
  checkError.value = null;
  try {
    check.value = await api.videos.checkClubStorage();
  } catch (e) {
    checkError.value = errorMessage(e);
  } finally {
    checking.value = false;
  }
}
const checkOk = computed(() => !!check.value && check.value.matching === check.value.videos);

// --- Equipos

type TeamKey = 'team' | 'videos' | 'size';
const teamRows = computed(() => report.value?.teams ?? []);
const teamTable = useSort<ClubStorageTeamDto, TeamKey>(
  teamRows,
  { team: (t) => t.teamName, videos: (t) => t.videos, size: (t) => t.sizeBytes + t.uploadingBytes },
  'size',
  { ascendingFirst: ['team'] },
);
const share = (bytes: number) => (summary.value && summary.value.usedBytes > 0 ? Math.round((bytes / summary.value.usedBytes) * 100) : 0);

const teamSteps = [[], ['stacked']] as const;
// La última columna se ordena y va a la derecha: sin el last:pr-1, la zona de clic del botón de ordenar sobresale de la
// caja y FitBox la apilaría aunque quepa.
const tt = {
  box: 'group/teams overflow-x-hidden data-[stacked]:overflow-x-auto',
  table: 'min-w-full text-sm group-data-[stacked]/teams:block',
  head: 'text-xs text-slate-500 group-data-[stacked]/teams:hidden',
  th: 'px-2 py-2 text-left first:pl-0 last:pr-1',
  body: 'divide-y divide-slate-100 group-data-[stacked]/teams:block',
  row: 'align-middle group-data-[stacked]/teams:block group-data-[stacked]/teams:py-3',
  td: 'px-2 py-2 first:pl-0 last:pr-1 group-data-[stacked]/teams:block group-data-[stacked]/teams:px-0 group-data-[stacked]/teams:py-0.5',
  num: 'text-right tabular-nums group-data-[stacked]/teams:text-left',
  label: 'hidden text-xs text-slate-500 group-data-[stacked]/teams:inline',
} as const;

// --- Vídeos

const teamFilter = ref<string>('all');
const teamOptions = computed<ChoiceOption[]>(() => [
  { value: 'all', label: 'Todos', count: videos.value.length },
  ...(report.value?.teams ?? []).filter((t) => t.videos > 0).map((t) => ({ value: t.teamId, label: t.teamName, count: t.videos })),
]);
watch(teamOptions, (options) => { if (!options.some((o) => o.value === teamFilter.value)) teamFilter.value = 'all'; });
const videoRows = computed(() => videos.value.filter((v) => teamFilter.value === 'all' || v.teamId === teamFilter.value));
const filteredBytes = computed(() => videoRows.value.reduce((sum, v) => sum + v.sizeBytes, 0));

type VideoKey = 'match' | 'team' | 'size' | 'uploaded';
const videoTable = useSort<ClubStorageVideoDto, VideoKey>(
  videoRows,
  {
    match: (v) => (v.kickoffAt ? Date.parse(v.kickoffAt) : null),
    team: (v) => v.teamName,
    size: (v) => v.sizeBytes,
    uploaded: (v) => Date.parse(v.uploadedAt),
  },
  'size',
  { ascendingFirst: ['team'] },
);
const videoSortOptions: SelectOption[] = [
  { value: 'size', label: 'Lo que ocupa' },
  { value: 'match', label: 'Fecha del partido' },
  { value: 'uploaded', label: 'Fecha de subida' },
  { value: 'team', label: 'Equipo' },
];

const statusTone: Record<VideoStatus, Tone> = { Ready: 'green', Processing: 'blue', Uploaded: 'slate', Failed: 'amber' };
const sheetLink = (v: ClubStorageVideoDto) => ({ name: 'sheet', params: { squadId: v.squadId, matchId: v.matchId }, query: { tab: 'video' } });

const videoSteps = [[], ['tight'], ['stacked']] as const;
const vt = {
  box: 'group/videos overflow-x-hidden data-[stacked]:overflow-x-auto',
  picker: 'hidden border-b border-slate-100 pb-2 group-data-[stacked]/videos:flex',
  table: 'min-w-full text-sm group-data-[stacked]/videos:block group-data-[tight]/videos:text-xs',
  head: 'text-xs text-slate-500 group-data-[stacked]/videos:hidden',
  th: 'px-2 py-2 text-left first:pl-0 last:pr-0 group-data-[tight]/videos:px-1',
  body: 'divide-y divide-slate-100 group-data-[stacked]/videos:block',
  row: 'align-top group-data-[stacked]/videos:block group-data-[stacked]/videos:py-3',
  td: 'px-2 py-2 first:pl-0 last:pr-0 group-data-[tight]/videos:px-1 group-data-[stacked]/videos:block group-data-[stacked]/videos:px-0 group-data-[stacked]/videos:py-0.5',
  title: 'min-w-[12rem] group-data-[tight]/videos:min-w-[9rem] group-data-[stacked]/videos:min-w-0',
  num: 'text-right group-data-[stacked]/videos:text-left',
  label: 'hidden text-xs text-slate-500 group-data-[stacked]/videos:inline',
} as const;

const percentOf = (part: number, total: number) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0);
</script>

<template>
  <div class="mx-auto max-w-medium">
    <PageHeader
      title="Espacio de vídeo"
      subtitle="Lo que ocupan los vídeos de todos vuestros equipos en el espacio que incluye la licencia del club, partido a partido. Solo lo ve la cuenta del club."
    >
      <template v-if="auth.isClub && report" #actions>
        <button
          type="button"
          class="btn-secondary"
          v-busy="checking"
          :disabled="checking"
          title="Mira en el almacén lo que ocupan de verdad los archivos de vuestros vídeos"
          @click="runCheck"
        >
          <Icon icon="cloud" class="mr-1.5 h-3.5 w-3.5" />Comprobar en el almacén
        </button>
      </template>
    </PageHeader>

    <Alert v-if="!auth.isClub" kind="warning">Solo la cuenta del club ve el espacio de vídeo del club.</Alert>

    <template v-else>
      <Alert v-if="error" kind="error" class="mb-4">{{ error }}</Alert>
      <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
      <Spinner v-if="loading && !report" />

      <div v-if="report && summary" class="space-y-6">
        <!-- Resumen -->
        <section class="card">
          <StorageMeter :storage="summary" />
          <p class="mt-2 text-xs text-slate-500">
            {{ summary.includedGb }} GB incluidos en la licencia<template v-if="summary.packsInEffect > 0"> + {{ storagePacksLabel(summary.packsInEffect) }} de {{ summary.packGb }} GB</template>.
            Cuenta lo que ocupa cada vídeo (menos cuando el servidor lo comprime) y lo que reservan las subidas en curso.
          </p>
          <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Ocupado" :value="formatStorage(summary.usedBytes)" :hint="uploadingBytes > 0 ? `${formatStorage(uploadingBytes)} de subidas en curso` : `de ${formatStorage(summary.limitBytes)}`" accent />
            <StatCard label="Libre" :value="formatStorage(summary.freeBytes)" :hint="`${Math.max(0, 100 - percentOf(summary.usedBytes, summary.limitBytes))} % del espacio`" />
            <StatCard
              label="Vídeos"
              :value="videos.length"
              :hint="savedBytes > 0 ? `La compresión os ha ahorrado ${formatStorage(savedBytes)}` : teamsWithVideos > 0 ? `De ${teamsWithVideos === 1 ? '1 equipo' : `${teamsWithVideos} equipos`}` : 'Todavía ninguno'"
            />
          </div>
          <Alert v-if="summary.full" kind="warning" class="mt-4">
            <strong>No caben más vídeos.</strong> Hasta liberar espacio o ampliarlo, ningún equipo del club puede subir vídeos. El cuerpo técnico de
            cada equipo puede borrar desde el partido los que ya no necesitéis.
          </Alert>
          <Alert v-else-if="level > 0" kind="warning" class="mt-4">
            <strong>{{ level >= 95 ? 'El espacio de vídeo está casi lleno.' : 'Queda poco espacio de vídeo.' }}</strong>
            Ocupáis el {{ usedPercent }} % y quedan {{ formatStorage(summary.freeBytes) }} libres. Amplíalo aquí abajo o pide a los cuerpos
            técnicos que borren desde el partido los vídeos que ya no necesitéis, para que se puedan seguir subiendo partidos.
          </Alert>
        </section>

        <!-- Comprobación con el almacén -->
        <Alert v-if="checkError" kind="error">{{ checkError }}</Alert>
        <section v-if="check" class="card">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="font-semibold text-slate-900">Comprobación en el almacén</h2>
            <span class="text-xs text-slate-500">{{ formatKickoff(check.checkedAt) }}</span>
          </div>
          <Alert v-if="check.videos === 0" kind="info" class="mt-3">Todavía no hay ningún vídeo que comprobar.</Alert>
          <Alert v-else-if="checkOk" kind="success" class="mt-3">
            Todo cuadra: {{ check.videos === 1 ? 'el vídeo está' : `los ${check.videos} vídeos están` }} en el almacén y
            {{ check.videos === 1 ? 'ocupa' : 'ocupan' }} {{ formatStorage(check.storedBytes) }}, lo mismo que cuenta vuestro espacio.
          </Alert>
          <Alert v-else kind="warning" class="mt-3">
            {{ check.videos - check.matching }} de {{ check.videos }} vídeos no cuadran con el almacén. En vuestro espacio cuenta lo que dice cada vídeo;
            si no se arregla solo en un rato (una compresión que está acabando), avisa al soporte.
          </Alert>
          <ul v-if="check.teams.length > 1" class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <li v-for="team in check.teams" :key="team.teamId" class="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-xs">
              <span class="min-w-0 break-words font-medium text-slate-800">{{ team.teamName }}</span>
              <span class="shrink-0 tabular-nums" :class="team.expectedBytes === team.storedBytes ? 'text-slate-600' : 'font-semibold text-warning'">
                <Icon :icon="team.expectedBytes === team.storedBytes ? 'circle-check' : 'triangle-exclamation'" class="mr-1 h-3 w-3" />{{ formatStorage(team.storedBytes) }}
                <template v-if="team.expectedBytes !== team.storedBytes"> de {{ formatStorage(team.expectedBytes) }}</template>
              </span>
            </li>
          </ul>
          <div v-if="check.missing.length" class="mt-3">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">No están en el almacén</p>
            <ul class="mt-1 space-y-1 text-sm">
              <li v-for="issue in check.missing" :key="issue.videoId" class="break-words text-slate-700">
                {{ issue.title }} <span class="text-xs text-slate-500">· {{ issue.teamName }} · {{ formatStorage(issue.expectedBytes) }}</span>
              </li>
            </ul>
          </div>
          <div v-if="check.sizeMismatch.length" class="mt-3">
            <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Ocupan otra cosa en el almacén</p>
            <ul class="mt-1 space-y-1 text-sm">
              <li v-for="issue in check.sizeMismatch" :key="issue.videoId" class="break-words text-slate-700">
                {{ issue.title }}
                <span class="text-xs text-slate-500">· {{ issue.teamName }} · {{ formatStorage(issue.expectedBytes) }} en vuestro espacio, {{ formatStorage(issue.storedBytes ?? 0) }} en el almacén</span>
              </li>
            </ul>
          </div>
          <p v-if="check.extraFiles > 0" class="mt-3 text-xs text-slate-500">
            Hay {{ check.extraFiles === 1 ? '1 archivo suelto' : `${check.extraFiles} archivos sueltos` }} ({{ formatStorage(check.extraBytes) }}) que no son de ningún vídeo:
            no cuentan en vuestro espacio.
          </p>
        </section>

        <!-- Ampliar o reducir el espacio -->
        <section v-if="license && catalog" class="card">
          <h2 class="font-semibold text-slate-900">Ampliar el espacio</h2>
          <p class="mt-1 text-xs text-slate-500">Va con la licencia del club: se paga con ella y se renueva con ella.</p>
          <StoragePacksEditor :license="license" :catalog="catalog" class="mt-4" @changed="onStorageChanged" />
        </section>

        <!-- Equipos -->
        <section class="card">
          <h2 class="font-semibold text-slate-900">Por equipo</h2>
          <FitBox :steps="teamSteps" :class="tt.box" class="mt-3">
            <table :class="tt.table">
              <thead :class="tt.head">
                <tr>
                  <SortHeader :class="tt.th" label="Equipo" v-bind="teamTable.state('team')" @sort="teamTable.sortBy('team')" />
                  <SortHeader :class="[tt.th, 'text-right']" label="Vídeos" v-bind="teamTable.state('videos')" @sort="teamTable.sortBy('videos')" />
                  <SortHeader :class="[tt.th, 'text-right']" label="Ocupa" title="Lo que ocupan sus vídeos y sus subidas en curso" v-bind="teamTable.state('size')" @sort="teamTable.sortBy('size')" />
                </tr>
              </thead>
              <tbody :class="tt.body">
                <tr v-for="team in teamTable.sorted.value" :key="team.teamId" :class="tt.row">
                  <td :class="tt.td">
                    <TeamName :name="team.teamName" :crest-url="team.teamCrestUrl" :team-id="team.teamId" size="sm" class="min-w-0" />
                  </td>
                  <td :class="[tt.td, tt.num]" class="text-slate-700"><span :class="tt.label">Vídeos: </span>{{ team.videos }}</td>
                  <td :class="[tt.td, tt.num]">
                    <span :class="tt.label">Ocupa: </span>
                    <span class="whitespace-nowrap font-semibold text-slate-900">{{ formatStorage(team.sizeBytes + team.uploadingBytes) }}</span>
                    <span class="ml-1.5 text-xs text-slate-500">{{ share(team.sizeBytes + team.uploadingBytes) }} %</span>
                    <p v-if="team.uploadingBytes > 0" class="whitespace-nowrap text-xs text-slate-500 group-data-[stacked]/teams:ml-1.5 group-data-[stacked]/teams:inline">
                      {{ formatStorage(team.uploadingBytes) }} subiéndose
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </FitBox>
        </section>

        <!-- Subidas en curso -->
        <section v-if="uploads.length" class="card">
          <h2 class="font-semibold text-slate-900">Subidas en curso</h2>
          <p class="mt-1 text-xs text-slate-500">
            Lo que van a ocupar ya cuenta en el espacio, para que no se llene a mitad de subida. Una subida abandonada deja de contar cuando caduca.
          </p>
          <ul class="mt-3 space-y-3">
            <li v-for="upload in uploads" :key="upload.uploadId" class="rounded-lg border border-line px-3 py-2">
              <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                <span class="min-w-0 break-words font-medium text-slate-900">{{ upload.teamName }} · {{ videoPartLabels[upload.part] }}</span>
                <span class="whitespace-nowrap tabular-nums text-slate-600">{{ formatStorage(upload.receivedBytes) }} de {{ formatStorage(upload.sizeBytes) }}</span>
              </div>
              <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                <div class="h-full rounded-full bg-brand-500" :style="{ width: `${percentOf(upload.receivedBytes, upload.sizeBytes)}%` }" />
              </div>
              <p class="mt-1 text-xs text-slate-500">La sube {{ upload.uploadedBy }} · caduca el {{ formatKickoff(upload.expiresAt) }} si no recibe nada más</p>
            </li>
          </ul>
        </section>

        <!-- Vídeos -->
        <section class="card space-y-3">
          <div>
            <h2 class="font-semibold text-slate-900">Lo que ocupa cada partido</h2>
            <p class="mt-1 text-xs text-slate-500">
              Para liberar espacio, el cuerpo técnico de cada equipo puede borrar desde el partido los vídeos que ya no necesitéis.
            </p>
          </div>
          <p v-if="videos.length === 0" class="text-sm text-slate-500">Todavía no habéis subido ningún vídeo.</p>
          <template v-else>
            <ChoiceToggle v-if="teamOptions.length > 2" v-model="teamFilter" :options="teamOptions" label="Equipo del que enseñar los vídeos" size="xs" min-item="8rem" />
            <p v-if="teamFilter !== 'all'" class="text-xs text-slate-500">{{ videoRows.length }} de {{ videos.length }} · {{ formatStorage(filteredBytes) }}</p>
            <FitBox :steps="videoSteps" :class="vt.box">
              <SortPicker
                :class="vt.picker"
                :options="videoSortOptions"
                :sort-key="videoTable.sortKey.value"
                :sort-desc="videoTable.sortDesc.value"
                :kinds="{ match: 'date', uploaded: 'date', team: 'text' }"
                label="Columna por la que se ordenan los vídeos"
                @sort="videoTable.sortBy"
              />
              <table :class="vt.table">
                <thead :class="vt.head">
                  <tr>
                    <SortHeader :class="vt.th" label="Partido" title="Fecha del partido" v-bind="videoTable.state('match')" @sort="videoTable.sortBy('match')" />
                    <SortHeader :class="vt.th" label="Equipo" v-bind="videoTable.state('team')" @sort="videoTable.sortBy('team')" />
                    <SortHeader :class="[vt.th, 'text-right']" label="Ocupa" v-bind="videoTable.state('size')" @sort="videoTable.sortBy('size')" />
                    <SortHeader :class="vt.th" label="Subido" title="Fecha de subida" v-bind="videoTable.state('uploaded')" @sort="videoTable.sortBy('uploaded')" />
                    <th :class="vt.th"><span class="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody :class="vt.body">
                  <tr v-for="v in videoTable.sorted.value" :key="v.videoId" :class="vt.row">
                    <td :class="[vt.td, vt.title]">
                      <p class="break-words font-medium text-slate-900">{{ v.title }}</p>
                      <p class="text-xs text-slate-500">
                        {{ videoPartLabels[v.part] }}<template v-if="v.kickoffAt"> · {{ formatDate(v.kickoffAt) }}</template>
                      </p>
                    </td>
                    <td :class="vt.td" class="text-slate-700"><span :class="vt.label">Equipo: </span>{{ v.teamName }}</td>
                    <td :class="[vt.td, vt.num]">
                      <span :class="vt.label">Ocupa: </span>
                      <span class="whitespace-nowrap font-semibold tabular-nums text-slate-900">{{ formatStorage(v.sizeBytes) }}</span>
                      <p v-if="v.originalSizeBytes" class="whitespace-nowrap text-xs text-slate-500 group-data-[stacked]/videos:ml-1.5 group-data-[stacked]/videos:inline">
                        antes {{ formatStorage(v.originalSizeBytes) }}
                      </p>
                      <Badge v-if="v.status !== 'Ready'" :tone="statusTone[v.status]" class="mt-1 group-data-[stacked]/videos:ml-1.5">{{ videoStatusLabels[v.status] }}</Badge>
                    </td>
                    <td :class="vt.td" class="text-xs text-slate-500">
                      <span :class="vt.label">Subido: </span>{{ formatDate(v.uploadedAt) }} · {{ v.uploadedBy }}
                    </td>
                    <td :class="vt.td" class="whitespace-nowrap text-right group-data-[stacked]/videos:pt-2 group-data-[stacked]/videos:text-left">
                      <RouterLink :to="sheetLink(v)" class="btn-secondary btn-sm" :title="`Abrir el vídeo de ${v.title}`">
                        <Icon icon="play" class="mr-1.5 h-3 w-3" />Ver
                      </RouterLink>
                    </td>
                  </tr>
                </tbody>
              </table>
            </FitBox>
          </template>
        </section>
      </div>
    </template>
  </div>
</template>
