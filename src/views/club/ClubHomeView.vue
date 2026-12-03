<script setup lang="ts">
import { computed, reactive, ref, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import LicensePanel from '@/components/licensing/LicensePanel.vue';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import SearchSelect from '@/components/ui/SearchSelect.vue';
import SortHeader from '@/components/ui/SortHeader.vue';
import Spinner from '@/components/ui/Spinner.vue';
import SquadAccessCard from '@/components/squads/SquadAccessCard.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import VerifiedBadge from '@/components/clubs/VerifiedBadge.vue';
import { useAsync } from '@/composables/useAsync';
import { useSort } from '@/composables/useSort';
import { useAuthStore } from '@/stores/auth';
import type { AppointmentDto, AppointmentStatus, ClubDto, ClubFilialDto, StaffRole } from '@/types/api';
import { appointmentStatusLabels, appointmentStatusTone, formatDate, formatKickoff, licenseStatusLabels, licenseStatusTone, staffRoleLabels, staffRoleOptions } from '@/utils/format';
import { confirmDialog } from '@/composables/useConfirm';
import TeamName from '@/components/teams/TeamName.vue';
import DashboardSearch from '@/components/search/DashboardSearch.vue';
import RefereesDashboardCard from '@/components/referees/RefereesDashboardCard.vue';
import ReschedulesDashboardCard from '@/components/reschedules/ReschedulesDashboardCard.vue';

const auth = useAuthStore();
const router = useRouter();

const { data, loading, error, run } = useAsync(() => api.clubs.me());
const club = computed<ClubDto | null>(() => data.value);

const busy = ref(false);
const actionError = ref<string | null>(null);
const notice = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

async function act(fn: () => Promise<string | void>) {
  busy.value = true;
  actionError.value = null;
  notice.value = null;
  fieldErrors.value = {};
  try {
    notice.value = (await fn()) || null;
  } catch (e) {
    actionError.value = errorMessage(e);
    if (e instanceof ApiError) fieldErrors.value = e.fieldErrors;
  } finally {
    busy.value = false;
  }
}

// El club abre la plantilla de su equipo en la temporada para que su cuerpo técnico trabaje en ella; él la consulta.
function openSquad(teamId: string) {
  void act(async () => {
    const { squadId } = await api.clubs.openSquad(teamId);
    await auth.refreshAccount();
    await router.push({ name: 'squad', params: { squadId } });
  });
}

// --- Equipos del club ---
// La licencia es del club y cubre el primer equipo y sus filiales: no se vinculan equipos de otros clubes. Si el
// proveedor publica un filial nuevo del club, aparece aquí para añadirlo.
function addFilial(filial: ClubFilialDto) {
  void act(async () => {
    data.value = await api.clubs.addTeam(filial.teamId);
    await auth.refreshAccount();
    return `${filial.teamName} ya está cubierto por la licencia del club.`;
  });
}

async function removeTeam(teamId: string, teamName: string) {
  const ok = await confirmDialog({
    title: `Quitar ${teamName}`,
    message: 'Dejará de estar cubierto por la licencia del club y de aparecer en tu club. Los nombramientos ya emitidos no cambian.',
    confirmLabel: 'Quitar',
    danger: true,
  });
  if (!ok) return;
  void act(async () => {
    data.value = await api.clubs.removeTeam(teamId);
    await auth.refreshAccount();
  });
}

// --- Nombramientos ---
const appointmentForm = reactive<{ teamId: string; coachName: string; email: string; role: StaffRole; validUntil: string }>({
  teamId: '',
  coachName: '',
  email: '',
  role: 'HeadCoach',
  validUntil: '',
});

const selectedTeam = computed(() => club.value?.teams.find((t) => t.teamId === appointmentForm.teamId) ?? null);
const lastCreated = shallowRef<AppointmentDto | null>(null);

function createAppointment() {
  void act(async () => {
    lastCreated.value = await api.clubs.createAppointment({
      teamId: appointmentForm.teamId,
      coachName: appointmentForm.coachName.trim(),
      email: appointmentForm.email.trim() || null,
      role: appointmentForm.role,
      validUntil: appointmentForm.validUntil || null,
    });
    appointmentForm.coachName = '';
    appointmentForm.email = '';
    appointmentForm.validUntil = '';
    await run();
  });
}

const editingId = ref<string | null>(null);
const editValidUntil = ref('');

function startEdit(appointment: AppointmentDto) {
  editingId.value = appointment.id;
  editValidUntil.value = appointment.validUntil;
}

function saveValidity(appointment: AppointmentDto) {
  void act(async () => {
    await api.clubs.updateAppointment(appointment.id, editValidUntil.value);
    editingId.value = null;
    await run();
    return `Nombramiento de ${appointment.coachName} válido hasta ${formatDate(editValidUntil.value)}.`;
  });
}

async function revoke(appointment: AppointmentDto) {
  if (!(await confirmDialog({ title: `Revocar el nombramiento de ${appointment.coachName}`, message: 'Si ya lo canjeó, saldrá del cuerpo técnico de la plantilla.', confirmLabel: 'Revocar', danger: true }))) return;
  void act(async () => {
    await api.clubs.revokeAppointment(appointment.id);
    if (lastCreated.value?.id === appointment.id) lastCreated.value = null;
    await run();
    return 'Nombramiento revocado.';
  });
}

const copied = ref<string | null>(null);
async function copyCode(appointment: AppointmentDto) {
  if (!appointment.accessCode) return;
  try {
    await navigator.clipboard.writeText(appointment.accessCode);
    copied.value = appointment.id;
    setTimeout(() => (copied.value = null), 2000);
  } catch {
    /* portapapeles no disponible: el código queda visible */
  }
}

const appointmentOrder: Record<AppointmentStatus, number> = { Pending: 0, Active: 1, Expired: 2, Revoked: 3 };
// De partida, lo más reciente primero: así manda la fecha dentro de cada estado (el orden inicial) y en los empates.
const appointments = computed(() => [...(club.value?.appointments ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
type AppointmentSortKey = 'coach' | 'team' | 'status' | 'validity';
const { sorted: sortedAppointments, sortBy, state } = useSort<AppointmentDto, AppointmentSortKey>(
  appointments,
  {
    coach: (a) => a.coachName,
    team: (a) => a.teamName,
    status: (a) => appointmentOrder[a.status],
    validity: (a) => Date.parse(a.validUntil),
  },
  'status',
  { desc: false, ascendingFirst: ['coach', 'team', 'status'] },
);
</script>

<template>
  <PageHeader :title="club?.name ?? auth.displayName" subtitle="Gestión del club: taquilla, pases, equipos, licencias y nombramientos de sus técnicos. Las plantillas las lleva su cuerpo técnico; tú las consultas.">
    <template v-if="club?.verifiedAt" #title-badge>
      <VerifiedBadge :since="club.verifiedAt" :name="club.name" size="xl" />
    </template>
    <template #actions>
      <DashboardSearch />
      <RouterLink to="/ajustes" title="Cambiar el escudo en Ajustes" class="inline-flex size-14 shrink-0 items-center justify-center rounded-full leading-none ring-offset-2 ring-offset-canvas transition-shadow hover:ring-2 hover:ring-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
        <TeamCrest :src="auth.clubCrestUrl" :name="club?.name ?? auth.displayName" size="lg" />
      </RouterLink>
    </template>
  </PageHeader>

  <Spinner v-if="loading && !club" />
  <Alert v-else-if="error" kind="error">{{ error }}</Alert>

  <template v-else-if="club">
    <Alert v-if="actionError" kind="error" class="mb-4">{{ actionError }}</Alert>
    <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>

    <!-- Lo primero al entrar: lo que gestiona el club. Cinco accesos que se apilan si la tarjeta no es ancha (@container). -->
    <section class="card mb-6" aria-labelledby="club-management">
      <h2 id="club-management" class="font-semibold text-slate-900">Gestión del club</h2>
      <p class="mt-1 text-xs text-slate-500">La agenda, los partidos, los entrenamientos y las convocatorias los prepara tu cuerpo técnico: tú los consultas, todos juntos en «Agenda del club» o en la plantilla de cada equipo.</p>
      <div class="@container mt-3">
        <nav class="grid grid-cols-1 gap-2 @md:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5" aria-label="Gestión del club">
          <RouterLink :to="{ name: 'club-agenda' }" class="btn-secondary justify-center py-2.5">
            <Icon icon="calendar-days" class="mr-1.5 h-3.5 w-3.5" />Agenda del club
          </RouterLink>
          <RouterLink :to="{ name: 'club-attendance' }" class="btn-primary justify-center py-2.5">
            <Icon icon="ticket" class="mr-1.5 h-3.5 w-3.5" />Taquilla
          </RouterLink>
          <RouterLink :to="{ name: 'club-passes' }" class="btn-secondary justify-center py-2.5">
            <Icon icon="key" class="mr-1.5 h-3.5 w-3.5" />Pases
          </RouterLink>
          <RouterLink :to="{ name: 'licenses' }" class="btn-secondary justify-center py-2.5">
            <Icon icon="credit-card" class="mr-1.5 h-3.5 w-3.5" />Licencias
          </RouterLink>
          <a href="#nombrar-tecnico" class="btn-secondary justify-center py-2.5">
            <Icon icon="user-check" class="mr-1.5 h-3.5 w-3.5" />Nombrar técnicos
          </a>
        </nav>
      </div>
    </section>

    <!-- La plantilla de cada equipo: la lleva su cuerpo técnico; el club la consulta -->
    <div v-if="club.teams.length > 0" class="mb-6 grid gap-4" :class="club.teams.length > 1 ? 'lg:grid-cols-2' : ''">
      <template v-for="team in club.teams" :key="`access-${team.teamId}`">
        <SquadAccessCard
          v-if="team.squadId"
          :squad-id="team.squadId"
          :team-id="team.teamId"
          :team-name="team.teamName"
          :team-short-name="team.teamShortName"
          :crest-url="team.teamCrestUrl"
          :subtitle="team.competitionName ? `${team.competitionName} · ${team.seasonLabel}` : null"
          readonly
        >
          <template #badges>
            <Badge :tone="licenseStatusTone[team.license]">Licencia {{ licenseStatusLabels[team.license].toLowerCase() }}</Badge>
            <Badge :tone="team.activeAppointments > 0 ? 'green' : 'amber'">{{ team.activeAppointments }} {{ team.activeAppointments === 1 ? 'técnico vigente' : 'técnicos vigentes' }}</Badge>
          </template>
        </SquadAccessCard>
        <article v-else class="card flex flex-wrap items-center gap-4">
          <TeamCrest :src="team.teamCrestUrl" :name="team.teamName" :short-name="team.teamShortName" size="lg" />
          <div class="min-w-0 flex-1">
            <p class="eyebrow">Plantilla</p>
            <h2 class="min-w-0 break-words text-lg font-semibold text-slate-900">{{ team.teamName }}</h2>
            <p class="text-sm text-slate-500">
              Todavía no tiene plantilla esta temporada. Ábrela para que tu cuerpo técnico trabaje en ella (fichas, agenda,
              convocatorias, actas internas, vídeos y lesiones); los técnicos que nombres entrarán en la misma y tú la consultarás.
            </p>
          </div>
          <button type="button" class="btn-primary" v-busy="busy" :disabled="busy || !team.seasonId" @click="openSquad(team.teamId)">
            <Icon icon="users" class="mr-1.5 h-3.5 w-3.5" />Abrir plantilla
          </button>
        </article>
      </template>
    </div>

    <ReschedulesDashboardCard v-if="club.teams.length > 0" class="mb-6" />
    <RefereesDashboardCard v-if="club.teams.length > 0" class="mb-6" />

    <!-- Filiales del club publicados después del alta -->
    <section v-if="club.availableFilials.length" class="card mb-6">
      <h2 class="font-semibold text-slate-900">Filiales sin añadir</h2>
      <p class="mt-1 text-sm text-slate-500">
        Equipos de tu club que el proveedor ha publicado después de tu alta. Al añadirlos quedan cubiertos por la misma licencia, sin coste extra, y pueden usar las licencias de técnico del club.
      </p>
      <ul class="mt-3 divide-y divide-slate-100">
        <li v-for="filial in club.availableFilials" :key="filial.teamId" class="flex flex-wrap items-center gap-3 py-3">
          <TeamCrest :src="filial.teamCrestUrl" :name="filial.teamName" />
          <div class="min-w-0 flex-1">
            <p class="break-words font-medium text-slate-900">{{ filial.teamName }}</p>
            <p v-if="filial.competitionName" class="text-xs text-slate-500">{{ filial.competitionName }}</p>
          </div>
          <button type="button" class="btn-primary btn-sm py-1.5" v-busy="busy" :disabled="busy" @click="addFilial(filial)">
            <Icon icon="plus" class="h-3 w-3" />Añadir a la licencia
          </button>
        </li>
      </ul>
    </section>

    <!-- Equipos -->
    <section class="card mb-6">
      <h2 class="font-semibold text-slate-900">Equipos del club</h2>
      <p class="mt-1 text-xs text-slate-500">El primer equipo y sus filiales, todos con la misma licencia del club. Las licencias de técnico son una bolsa del club que repartes entre ellos.</p>
      <p v-if="club.teams.length === 0" class="mt-2 text-sm text-slate-500">
        Ningún equipo del proveedor se reconoció con el nombre del club.
      </p>
      <ul v-else class="mt-3 divide-y divide-slate-100">
        <li v-for="team in club.teams" :key="team.teamId" class="flex flex-wrap items-center gap-3 py-3">
          <TeamCrest :src="team.teamCrestUrl" :name="team.teamName" :short-name="team.teamShortName" />
          <div class="min-w-0 flex-1 basis-48">
            <RouterLink :to="{ name: 'team', params: { teamId: team.teamId } }" class="font-medium text-slate-900 hover:text-accent-400">{{ team.teamName }}</RouterLink>
            <p class="text-xs text-slate-500">
              <template v-if="team.competitionName">{{ team.competitionName }} · {{ team.seasonLabel }}<template v-if="team.seasonEndsOn"> · temporada hasta {{ formatDate(team.seasonEndsOn) }}</template></template>
              <template v-else>Sin temporada en curso en el proveedor</template>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge :tone="licenseStatusTone[team.license]" :title="`Licencia ${licenseStatusLabels[team.license].toLowerCase()} · hasta el ${formatDate(team.licenseValidUntil)}`">Licencia {{ licenseStatusLabels[team.license].toLowerCase() }}</Badge>
            <Badge :tone="team.activeAppointments > 0 ? 'green' : 'amber'">{{ team.activeAppointments }} {{ team.activeAppointments === 1 ? 'técnico vigente' : 'técnicos vigentes' }}</Badge>
            <button
              v-if="club.teams.length > 1"
              type="button"
              class="btn-ghost-danger btn-sm px-2"
              v-busy="busy"
              :disabled="busy"
              @click="removeTeam(team.teamId, team.teamName)"
            >Quitar</button>
          </div>
        </li>
      </ul>
    </section>

    <LicensePanel class="mb-6" />

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <!-- Nuevo nombramiento -->
      <section id="nombrar-tecnico" class="card scroll-mt-24 self-start">
        <h2 class="font-semibold text-slate-900">Nombrar a un técnico</h2>
        <p class="mt-1 text-xs text-slate-500">
          Obtendrás un código de acceso para entregarle. Al canjearlo entra en el cuerpo técnico de la plantilla del equipo
          (se crea si no existe) hasta la fecha de validez, nunca más allá de la temporada.
        </p>
        <form class="mt-4 space-y-3" @submit.prevent="createAppointment">
          <div>
            <label class="label" for="ap-team">Equipo</label>
            <SearchSelect
              id="ap-team"
              :model-value="appointmentForm.teamId || null"
              placeholder="— Elige un equipo —"
              :options="club.teams.map((t) => ({ value: t.teamId, label: t.teamName, hint: t.competitionName ?? undefined, disabled: !t.seasonId, crest: t.teamCrestUrl ?? `/api/teams/${t.teamId}/crest` }))"
              @update:model-value="appointmentForm.teamId = String($event ?? '')"
            />
            <p v-if="fieldErrors.teamId" class="field-error">{{ fieldErrors.teamId[0] }}</p>
          </div>
          <div>
            <label class="label" for="ap-name">Nombre del técnico</label>
            <input id="ap-name" v-model="appointmentForm.coachName" type="text" required maxlength="100" class="input" />
            <p v-if="fieldErrors.coachName" class="field-error">{{ fieldErrors.coachName[0] }}</p>
          </div>
          <div>
            <label class="label" for="ap-email">Email (opcional)</label>
            <input id="ap-email" v-model="appointmentForm.email" type="email" class="input" />
            <p v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email[0] }}</p>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label class="label" for="ap-role">Rol</label>
              <SearchSelect
                id="ap-role"
                :model-value="appointmentForm.role"
                :options="staffRoleOptions"
                @update:model-value="appointmentForm.role = ($event as StaffRole | null) ?? 'HeadCoach'"
              />
            </div>
            <div>
              <label class="label" for="ap-until">Válido hasta</label>
              <input id="ap-until" v-model="appointmentForm.validUntil" type="date" class="input" :max="selectedTeam?.seasonEndsOn ?? undefined" />
              <p class="mt-1 text-xs text-slate-400">Vacío = fin de temporada<template v-if="selectedTeam?.seasonEndsOn"> ({{ formatDate(selectedTeam.seasonEndsOn) }})</template>.</p>
            </div>
          </div>
          <button type="submit" class="btn-primary w-full" v-busy="busy" :disabled="busy || !appointmentForm.teamId || !appointmentForm.coachName.trim()">
            {{ busy ? 'Creando…' : 'Crear nombramiento y código' }}
          </button>
        </form>

        <div v-if="lastCreated?.accessCode" class="mt-4 rounded-xl border border-accent-400/40 bg-brand-500/10 p-4">
          <p class="text-xs font-semibold uppercase tracking-wide text-success">Código de acceso para {{ lastCreated.coachName }}</p>
          <p class="mt-1 font-mono text-2xl font-semibold tracking-[0.3em] text-slate-900">{{ lastCreated.accessCode }}</p>
          <p class="mt-1 text-xs text-slate-600">
            <TeamName :name="lastCreated.teamName" :team-id="lastCreated.teamId" /> · {{ lastCreated.seasonLabel }} · hasta {{ formatDate(lastCreated.validUntil) }}. Con él se da de alta en
            <RouterLink :to="{ name: 'register', query: { code: lastCreated.accessCode } }" class="font-medium underline">Darme de alta</RouterLink>
            o, si ya tiene cuenta, lo canjea desde su panel.
          </p>
          <button type="button" class="btn-secondary btn-sm mt-2" @click="copyCode(lastCreated)">{{ copied === lastCreated.id ? 'Copiado ✓' : 'Copiar código' }}</button>
        </div>
      </section>

      <!-- Nombramientos -->
      <section class="card lg:col-span-2">
        <h2 class="font-semibold text-slate-900">Nombramientos</h2>
        <p v-if="sortedAppointments.length === 0" class="mt-2 text-sm text-slate-500">Todavía no has nombrado a ningún técnico.</p>
        <div v-else class="mt-3 overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <SortHeader class="py-2 pr-3 text-left" label="Técnico" v-bind="state('coach')" @sort="sortBy('coach')" />
                <SortHeader class="col-sm py-2 pr-3 text-left" label="Equipo" v-bind="state('team')" @sort="sortBy('team')" />
                <SortHeader class="py-2 pr-3 text-left" label="Estado" v-bind="state('status')" @sort="sortBy('status')" />
                <SortHeader class="col-md py-2 pr-3 text-left" label="Validez" title="Válido hasta" v-bind="state('validity')" @sort="sortBy('validity')" />
                <th class="py-2 text-right"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="appointment in sortedAppointments" :key="appointment.id" :class="appointment.status === 'Revoked' || appointment.status === 'Expired' ? 'text-slate-400' : ''">
                <td class="py-2 pr-3">
                  <p class="font-medium" :class="appointment.status === 'Active' || appointment.status === 'Pending' ? 'text-slate-800' : ''">{{ appointment.coachName }}</p>
                  <p class="text-xs text-slate-500">
                    {{ staffRoleLabels[appointment.role] }}<template v-if="appointment.coachDisplayName && appointment.coachId"> · cuenta:
                      <RouterLink :to="{ name: 'coach', params: { coachId: appointment.coachId } }" class="font-medium text-accent-400 hover:underline">{{ appointment.coachDisplayName }}</RouterLink></template><template v-else-if="appointment.email"> · {{ appointment.email }}</template>
                  </p>
                </td>
                <td class="col-sm py-2 pr-3">
                  <p><TeamName :name="appointment.teamName" :team-id="appointment.teamId" /></p>
                  <p class="text-xs text-slate-500">{{ appointment.seasonLabel }}</p>
                </td>
                <td class="py-2 pr-3">
                  <Badge :tone="appointmentStatusTone(appointment.status)">{{ appointmentStatusLabels[appointment.status] }}</Badge>
                  <div v-if="appointment.accessCode" class="mt-1 flex items-center gap-2">
                    <span class="font-mono text-sm tracking-widest text-slate-800">{{ appointment.accessCode }}</span>
                    <button type="button" class="btn-ghost btn-sm px-2 py-0.5" @click="copyCode(appointment)">{{ copied === appointment.id ? '✓' : 'Copiar' }}</button>
                  </div>
                  <p v-else-if="appointment.redeemedAt" class="mt-1 text-xs text-slate-500">Canjeado el {{ formatKickoff(appointment.redeemedAt) }}</p>
                </td>
                <td class="col-md py-2 pr-3 whitespace-nowrap">
                  <template v-if="editingId === appointment.id">
                    <input v-model="editValidUntil" type="date" class="input w-40 px-2 py-1" aria-label="Válido hasta" />
                  </template>
                  <template v-else>{{ formatDate(appointment.validFrom) }} → {{ formatDate(appointment.validUntil) }}</template>
                </td>
                <td class="py-2 text-right whitespace-nowrap">
                  <template v-if="appointment.status === 'Revoked'"></template>
                  <template v-else-if="editingId === appointment.id">
                    <button type="button" class="btn-primary btn-sm" v-busy="busy" :disabled="busy" @click="saveValidity(appointment)">Guardar</button>
                    <button type="button" class="btn-ghost btn-sm ml-1" @click="editingId = null">Cancelar</button>
                  </template>
                  <template v-else>
                    <button type="button" class="btn-ghost btn-sm" v-busy="busy" :disabled="busy" @click="startEdit(appointment)">Validez</button>
                    <button type="button" class="btn-ghost-danger btn-sm" v-busy="busy" :disabled="busy" @click="revoke(appointment)">Revocar</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </template>
</template>
