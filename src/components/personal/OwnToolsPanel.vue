<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { api } from '@/api';
import OwnToolsLocked from '@/components/personal/OwnToolsLocked.vue';
import TeamName from '@/components/teams/TeamName.vue';
import { trainingKindStyle } from '@/components/trainings/trainingKinds';
import Badge from '@/components/ui/Badge.vue';
import { useAccountLicense } from '@/composables/useAccountLicense';
import { useAuthStore } from '@/stores/auth';
import type { ExerciseDto, FollowDto, PlannedSessionDto } from '@/types/api';
import { formatDate, formatDurationMinutes, formatKickoff, individualLicenseLabels, toDateKey } from '@/utils/format';

/**
 * Panel de inicio del jugador o del técnico sin club: su licencia, lo que sigue y, el técnico, sus próximas sesiones y su
 * biblioteca. Y cómo entrar en un club cuando le den el código.
 */
const auth = useAuthStore();
const license = useAccountLicense();

const follows = shallowRef<FollowDto[] | null>(null);
const sessions = shallowRef<PlannedSessionDto[] | null>(null);
const exercises = shallowRef<ExerciseDto[] | null>(null);

async function load() {
  if (!license.accountLicensed.value) return;
  const today = new Date();
  const until = new Date(today);
  until.setDate(until.getDate() + 30);
  const [f, s, e] = await Promise.allSettled([
    api.personal.follows(),
    auth.isCoach ? api.personal.planned(toDateKey(today), toDateKey(until)) : Promise.resolve([] as PlannedSessionDto[]),
    auth.isCoach ? api.personal.exercises() : Promise.resolve([] as ExerciseDto[]),
  ]);
  follows.value = f.status === 'fulfilled' ? f.value : [];
  sessions.value = s.status === 'fulfilled' ? s.value.filter((x) => new Date(x.startsAt).getTime() + x.durationMinutes * 60_000 > Date.now()) : [];
  exercises.value = e.status === 'fulfilled' ? e.value : [];
}
watch(() => license.accountLicensed.value, () => void load(), { immediate: true });

const holder = computed<'Player' | 'Coach'>(() => (auth.isCoach ? 'Coach' : 'Player'));
const own = computed(() => {
  const l = license.individual.value;
  return l && !l.coveredByClub ? l : null;
});
// Lo que sigue, con su próximo partido primero.
const upcoming = computed(() =>
  [...(follows.value ?? [])]
    .filter((f) => !f.withdrawn)
    .sort((a, b) => (a.team.nextMatch?.kickoffAt ?? '9999').localeCompare(b.team.nextMatch?.kickoffAt ?? '9999'))
    .slice(0, 5),
);
</script>

<template>
  <div class="space-y-6">
    <!-- La licencia individual -->
    <section v-if="own" class="card flex flex-wrap items-center gap-3">
      <span class="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-500 sm:grid"><Icon icon="credit-card" class="h-4 w-4" /></span>
      <div class="min-w-[12rem] flex-1">
        <p class="font-semibold text-slate-900">{{ individualLicenseLabels[holder] }}</p>
        <p class="text-sm text-slate-600">
          <template v-if="own.status === 'Expired'">Caducó el {{ formatDate(own.validUntil) }}: tus herramientas propias esperan a que la renueves.</template>
          <template v-else-if="!own.contracted">Prueba gratis hasta el {{ formatDate(own.validUntil) }} · {{ own.daysLeft === 1 ? 'queda 1 día' : `quedan ${own.daysLeft} días` }}.</template>
          <template v-else-if="own.autoRenew && own.renewsOn">Vigente · se renueva el {{ formatDate(own.renewsOn) }}.</template>
          <template v-else>Vigente hasta el {{ formatDate(own.validUntil) }}, sin renovación.</template>
        </p>
      </div>
      <RouterLink :to="{ name: 'licenses' }" :class="own.status === 'Expired' || (!own.contracted && own.daysLeft <= 7) ? 'btn-primary' : 'btn-secondary'">
        {{ own.status === 'Expired' ? 'Renovar' : own.contracted ? 'Ver mi licencia' : 'Contratar' }}
      </RouterLink>
    </section>

    <OwnToolsLocked v-if="license.locked.value" :individual="license.individual.value" what="Tu panel" />

    <div v-else class="grid gap-6" :class="auth.isCoach ? 'lg:grid-cols-2' : ''">
      <!-- Seguimiento -->
      <section class="card">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 font-semibold text-slate-900"><Icon icon="star" class="h-4 w-4 text-gold" />Seguimiento</h2>
          <RouterLink :to="{ name: auth.isCoach ? 'agenda-follows' : 'follows' }" class="text-sm text-accent-400 hover:underline">Ver todo</RouterLink>
        </div>
        <p v-if="follows === null" class="text-sm text-slate-500">Cargando…</p>
        <p v-else-if="follows.length === 0" class="text-sm text-slate-600">
          Todavía no sigues a nadie. Pulsa «Seguir» en la ficha de un equipo o de un jugador:
          <RouterLink :to="{ name: 'teams' }" class="font-medium text-accent-400 hover:underline">ver equipos</RouterLink>.
        </p>
        <ul v-else class="divide-y divide-line text-sm">
          <li v-for="f in upcoming" :key="f.id" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <span class="min-w-0 font-medium text-slate-800">
              <template v-if="f.player">{{ f.player.fullName }} <span class="font-normal text-slate-500">· {{ f.team.name }}</span></template>
              <TeamName v-else :name="f.team.name" :crest-url="f.team.crestUrl" :team-id="f.team.id" />
            </span>
            <RouterLink v-if="f.team.nextMatch" :to="{ name: 'match', params: { matchId: f.team.nextMatch.matchId } }" class="text-xs text-slate-500 hover:text-accent-400">
              vs {{ f.team.nextMatch.opponent.name }} · {{ formatKickoff(f.team.nextMatch.kickoffAt) }}
            </RouterLink>
            <span v-else class="text-xs text-slate-400">Sin partido próximo</span>
          </li>
        </ul>
      </section>

      <!-- Agenda y biblioteca del técnico -->
      <section v-if="auth.isCoach" class="card">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 font-semibold text-slate-900"><Icon icon="calendar-days" class="h-4 w-4 text-brand-500" />Próximas sesiones</h2>
          <RouterLink :to="{ name: 'agenda' }" class="text-sm text-accent-400 hover:underline">Agenda</RouterLink>
        </div>
        <p v-if="sessions === null" class="text-sm text-slate-500">Cargando…</p>
        <p v-else-if="sessions.length === 0" class="text-sm text-slate-600">
          Nada planificado en los próximos 30 días.
          <RouterLink :to="{ name: 'agenda' }" class="font-medium text-accent-400 hover:underline">Planifica una sesión</RouterLink>.
        </p>
        <ul v-else class="divide-y divide-line text-sm">
          <li v-for="s in sessions.slice(0, 5)" :key="s.id" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <span class="inline-flex min-w-0 items-center gap-2">
              <span class="h-2.5 w-2.5 shrink-0 rounded-full border-2" :class="trainingKindStyle[s.kind].dot" />
              <span class="font-medium text-slate-800">{{ s.title }}</span>
            </span>
            <span class="text-xs text-slate-500">{{ formatKickoff(s.startsAt) }} · {{ formatDurationMinutes(s.durationMinutes) }}</span>
          </li>
        </ul>
        <p class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm text-slate-600">
          <Icon icon="book-open" class="h-3.5 w-3.5 text-brand-500" />
          <template v-if="exercises === null">Tu biblioteca…</template>
          <template v-else>{{ exercises.length === 1 ? '1 ejercicio' : `${exercises.length} ejercicios` }} en tu biblioteca.</template>
          <RouterLink :to="{ name: 'my-library' }" class="font-medium text-accent-400 hover:underline">Abrir</RouterLink>
        </p>
      </section>
    </div>

    <!-- Entrar en un club -->
    <section class="card max-w-3xl">
      <h2 class="flex items-center gap-2 font-semibold text-slate-900">
        <Icon icon="key" class="h-4 w-4 text-brand-500" />{{ auth.isCoach ? '¿Te ha nombrado un club?' : '¿Te ha dado tu club el código de tu ficha?' }}
        <Badge tone="slate">Sin club</Badge>
      </h2>
      <p v-if="auth.isCoach" class="mt-2 text-sm text-slate-600">
        Tu club te nombra para un equipo y una temporada y te entrega un <strong>código de acceso</strong>. Al canjearlo entras en el
        cuerpo técnico de esa plantilla, y tu agenda y tu biblioteca siguen contigo.
      </p>
      <p v-else class="mt-2 text-sm text-slate-600">
        Si tu club gestiona la plantilla en Tercer Tiempo, pídele el <strong>código personal</strong> de tu ficha: al introducirlo, tus
        números y tus partidos llegan solos y sigues con lo que ya sigues.
      </p>
      <RouterLink :to="auth.isCoach ? '/codigo-acceso' : '/invitacion'" class="btn-secondary mt-4">
        {{ auth.isCoach ? 'Canjear un código de acceso' : 'Tengo un código de invitación' }}
      </RouterLink>
    </section>
  </div>
</template>
