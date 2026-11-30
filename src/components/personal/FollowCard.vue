<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { resultStyle } from '@/components/matches/matchResult';
import Badge from '@/components/ui/Badge.vue';
import TeamCrest from '@/components/teams/TeamCrest.vue';
import TeamName from '@/components/teams/TeamName.vue';
import { confirmDialog } from '@/composables/useConfirm';
import type { FollowDto, FollowedMatchDto } from '@/types/api';
import { formatKickoff, outcomeLabels, positionLabels } from '@/utils/format';

/**
 * Un equipo o un jugador seguido: lo mismo que su ficha pública (liga, puesto, próximo partido, último resultado y, el
 * jugador, sus números según las actas) y la nota de quien sigue, que solo ve él.
 */
const props = defineProps<{ follow: FollowDto }>();
const emit = defineEmits<{ changed: [follow: FollowDto]; removed: [id: string] }>();

const NOTE_MAX = 2000;
const note = ref(props.follow.note ?? '');
watch(() => props.follow.note, (value) => {
  note.value = value ?? '';
});
const noteChanged = computed(() => note.value.trim() !== (props.follow.note ?? ''));
const busy = ref(false);
const error = ref<string | null>(null);

const team = computed(() => props.follow.team);
const player = computed(() => props.follow.player);
const outcomeKey = { W: 'win', D: 'draw', L: 'loss' } as const;

const matchLine = (m: FollowedMatchDto) => `J${m.matchday} · ${m.home ? 'en casa' : 'fuera'} · ${formatKickoff(m.kickoffAt)}`;
const score = (m: FollowedMatchDto) => (m.goalsFor !== null && m.goalsAgainst !== null ? `${m.goalsFor}-${m.goalsAgainst}` : null);

async function saveNote() {
  busy.value = true;
  error.value = null;
  try {
    emit('changed', await api.personal.setFollowNote(props.follow.id, note.value.trim() || null));
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}

async function unfollow() {
  const who = player.value?.fullName ?? team.value.name;
  const ok = await confirmDialog({
    title: `Dejar de seguir a ${who}`,
    message: props.follow.note ? 'Tu nota se borra con el seguimiento.' : 'Puedes volver a seguirlo cuando quieras desde su ficha.',
    confirmLabel: 'Dejar de seguir',
    danger: true,
  });
  if (!ok) return;
  busy.value = true;
  error.value = null;
  try {
    await api.personal.unfollow(props.follow.id);
    emit('removed', props.follow.id);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <article class="card flex flex-col gap-3">
    <header class="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2">
      <TeamCrest :src="team.crestUrl" :name="team.name" :short-name="team.shortName" size="md" />
      <div class="min-w-[9rem] flex-1">
        <template v-if="follow.kind === 'Player'">
          <p class="break-words font-semibold text-slate-900">
            <RouterLink
              v-if="player"
              :to="{ name: 'player-card', params: { teamId: team.id, entryId: player.rosterEntryId } }"
              class="hover:text-accent-400"
            >{{ player.fullName }}</RouterLink>
            <span v-else class="text-slate-500">Jugador retirado</span>
          </p>
          <p class="text-xs text-slate-500">
            <template v-if="player?.position">{{ positionLabels[player.position] }} · </template>
            <TeamName :name="team.name" :team-id="team.id" />
            <template v-if="player?.seasonLabel ?? team.seasonLabel"> · {{ player?.seasonLabel ?? team.seasonLabel }}</template>
          </p>
        </template>
        <template v-else>
          <p class="break-words font-semibold text-slate-900">
            <RouterLink :to="{ name: 'team', params: { teamId: team.id } }" class="hover:text-accent-400">{{ team.name }}</RouterLink>
          </p>
          <p class="text-xs text-slate-500">
            {{ [team.competitionName, team.seasonLabel].filter(Boolean).join(' · ') || 'Sin liga esta temporada' }}
          </p>
        </template>
      </div>
      <Badge v-if="team.position" tone="blue" class="shrink-0" :title="`${team.played ?? 0} jugados · ${team.points ?? 0} puntos`">
        {{ team.position }}.º · {{ team.points ?? 0 }} pts
      </Badge>
    </header>

    <p v-if="follow.withdrawn" class="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-slate-600">
      Su club lo ha retirado de la plantilla publicada: ya no se enseña nada de él. Puedes dejar de seguirlo o quedarte con tu nota.
    </p>

    <dl v-if="player?.stats" class="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
      <div class="rounded-lg bg-surface-2 px-2 py-1.5" :title="`${player.stats.started} de titular`">
        <dt class="text-2xs uppercase tracking-wide text-slate-500">Partidos</dt>
        <dd class="font-semibold tabular-nums text-slate-900">{{ player.stats.appearances }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 px-2 py-1.5">
        <dt class="text-2xs uppercase tracking-wide text-slate-500">Minutos</dt>
        <dd class="font-semibold tabular-nums text-slate-900">{{ player.stats.minutesPlayed }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 px-2 py-1.5">
        <dt class="text-2xs uppercase tracking-wide text-slate-500">Goles</dt>
        <dd class="font-semibold tabular-nums text-slate-900">{{ player.stats.goals }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 px-2 py-1.5">
        <dt class="text-2xs uppercase tracking-wide text-slate-500">Amarillas</dt>
        <dd class="font-semibold tabular-nums text-slate-900">{{ player.stats.yellowCards }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 px-2 py-1.5">
        <dt class="text-2xs uppercase tracking-wide text-slate-500">Rojas</dt>
        <dd class="font-semibold tabular-nums text-slate-900">{{ player.stats.redCards }}</dd>
      </div>
    </dl>
    <p v-if="player && player.shirtNumbers.length" class="text-xs text-slate-500">
      Dorsales usados según las actas:
      <span v-for="(usage, i) in player.shirtNumbers" :key="usage.number" class="tabular-nums">{{ i > 0 ? ', ' : '' }}{{ usage.number }} ({{ usage.matches }})</span>
    </p>

    <div v-if="!follow.withdrawn" class="space-y-1.5 text-sm">
      <p v-if="team.nextMatch" class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span class="text-xs font-semibold uppercase tracking-wide text-slate-500">Próximo</span>
        <RouterLink :to="{ name: 'match', params: { matchId: team.nextMatch.matchId } }" class="min-w-0 hover:text-accent-400">
          <TeamName prefix="vs" :name="team.nextMatch.opponent.name" :crest-url="team.nextMatch.opponent.crestUrl" />
        </RouterLink>
        <span class="text-xs text-slate-500">{{ matchLine(team.nextMatch) }}</span>
      </p>
      <p v-if="team.lastMatch" class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span class="text-xs font-semibold uppercase tracking-wide text-slate-500">Último</span>
        <RouterLink :to="{ name: 'match', params: { matchId: team.lastMatch.matchId } }" class="min-w-0 hover:text-accent-400">
          <TeamName prefix="vs" :name="team.lastMatch.opponent.name" :crest-url="team.lastMatch.opponent.crestUrl" />
        </RouterLink>
        <span
          v-if="team.lastMatch.outcome"
          class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-bold tabular-nums"
          :class="resultStyle[outcomeKey[team.lastMatch.outcome]].solid"
          :title="resultStyle[outcomeKey[team.lastMatch.outcome]].label"
        >{{ outcomeLabels[outcomeKey[team.lastMatch.outcome]] }} {{ score(team.lastMatch) }}</span>
      </p>
      <p v-if="!team.nextMatch && !team.lastMatch" class="text-xs text-slate-500">Sin partidos en la temporada que estás viendo.</p>
    </div>

    <div class="mt-auto">
      <label class="label" :for="`note-${follow.id}`">Tu nota <span class="font-normal text-slate-400">· solo la ves tú</span></label>
      <textarea
        :id="`note-${follow.id}`"
        v-model="note"
        rows="2"
        :maxlength="NOTE_MAX"
        class="input"
        placeholder="Lo que quieras recordar: cómo juega, qué vigilar…"
      ></textarea>
      <p v-if="error" class="field-error">{{ error }}</p>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" class="btn-ghost-danger btn-sm" :disabled="busy" @click="unfollow">
          <Icon icon="xmark" class="mr-1 h-3 w-3" />Dejar de seguir
        </button>
        <button v-if="noteChanged" type="button" class="btn-primary btn-sm" v-busy="busy" :disabled="busy" @click="saveNote">Guardar nota</button>
      </div>
    </div>
  </article>
</template>
