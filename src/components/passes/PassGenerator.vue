<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import Alert from '@/components/ui/Alert.vue';
import SearchSelect, { type SelectOption } from '@/components/ui/SearchSelect.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { useAsync } from '@/composables/useAsync';
import type { GiveableMatchDto } from '@/types/api';
import { formatDate, passContents } from '@/utils/format';
import MatchPassesPanel from '@/components/passes/MatchPassesPanel.vue';
import { fixture } from '@/components/passes/passes';

// «Generar un pase» sin entrar en el acta interna: se elige la plantilla y el partido y debajo sale la misma pestaña
// «Pases» del acta interna de ese partido (formulario, precio y los pases ya dados), con las mismas comprobaciones al
// generar. Lo elegido va en la dirección (plantilla, partido) para que al volver o recargar siga ahí.
const props = defineProps<{ club?: boolean }>();
const emit = defineEmits<{ changed: [] }>();

const route = useRoute();
const router = useRouter();
const { data, loading, error } = useAsync(() => api.passes.giveable(), { redirectOnError: false });

const squads = computed(() => data.value ?? []);
// Un pase abre el acta interna o el vídeo: sin ninguno de los dos, ese partido todavía no se puede dar.
const usable = (m: GiveableMatchDto) => m.hasSheet || m.hasVideo;

const squad = computed(() => squads.value.find((s) => s.squadId === route.query.plantilla) ?? squads.value[0] ?? null);
const match = computed(() => {
  const list = squad.value?.matches ?? [];
  return list.find((m) => m.match.id === route.query.partido && usable(m)) ?? list.find(usable) ?? null;
});

const choose = (query: { plantilla?: string; partido?: string }) => void router.replace({ query: { ...route.query, ...query } });

const squadOptions = computed<SelectOption[]>(() =>
  squads.value.map((s) => ({ value: s.squadId, label: s.teamName, hint: s.competitionName, group: `Temporada ${s.seasonLabel}` })),
);
const matchOptions = computed<SelectOption[]>(() =>
  (squad.value?.matches ?? []).map((m) => ({
    value: m.match.id,
    label: `J${m.match.matchday} · ${fixture(m.match)}`,
    hint: `${formatDate(m.match.kickoffAt)} · ${usable(m) ? passContents(m.hasSheet, m.hasVideo) : 'todavía sin acta interna ni vídeo'}`,
    disabled: !usable(m),
  })),
);
</script>

<template>
  <div>
    <Alert v-if="error" kind="error">{{ error }}</Alert>
    <Spinner v-else-if="loading && !data" />

    <template v-else-if="data">
      <section class="card @container">
        <h2 class="font-semibold text-slate-900">Generar un pase</h2>
        <p class="mt-1 text-xs text-slate-500">
          Elige el partido y, debajo, qué incluye el pase y su precio. Es lo mismo que la pestaña «Pases» del acta interna de
          cada partido: los dos sitios dan los mismos pases.
        </p>

        <p v-if="squads.length === 0" class="mt-3 text-sm text-slate-500">
          {{
            props.club
              ? 'Todavía no hay plantillas de vuestros equipos de las que dar pases.'
              : 'No estás en el cuerpo técnico de ninguna plantilla: los pases de un partido los dan su club y su cuerpo técnico.'
          }}
        </p>

        <div v-else class="mt-3 grid gap-3 @lg:grid-cols-2">
          <div class="min-w-0">
            <label class="label" for="pass-gen-squad">Plantilla</label>
            <SearchSelect
              v-if="squads.length > 1"
              id="pass-gen-squad"
              :model-value="squad?.squadId ?? null"
              :options="squadOptions"
              hint-as-description
              @update:model-value="(id) => choose({ plantilla: String(id), partido: undefined })"
            />
            <p v-else-if="squad" class="py-1.5 text-sm text-slate-900">
              {{ squad.teamName }} <span class="text-xs text-slate-500">· {{ squad.competitionName }} · {{ squad.seasonLabel }}</span>
            </p>
          </div>
          <div class="min-w-0">
            <label class="label" for="pass-gen-match">Partido</label>
            <SearchSelect
              v-if="squad && squad.matches.length > 0"
              id="pass-gen-match"
              :model-value="match?.match.id ?? null"
              :options="matchOptions"
              :searchable="true"
              hint-as-description
              placeholder="— Elige el partido —"
              @update:model-value="(id) => choose({ partido: String(id) })"
            />
            <p v-else class="py-1.5 text-sm text-slate-500">Esta plantilla todavía no ha jugado ningún partido.</p>
          </div>
        </div>

        <p v-if="squad && squad.matches.length > 0 && !match" class="mt-3 text-sm text-slate-500">
          Ningún partido jugado de esta plantilla tiene todavía acta interna ni vídeo: en cuanto registres el acta interna o
          subas el vídeo de uno, podrás dar pases de él.
        </p>
      </section>

      <!-- Sin volver a montarlo al cambiar de partido: el panel deja lo anterior atenuado y pasa al nuevo sin saltos. -->
      <MatchPassesPanel
        v-if="squad && match"
        :squad-id="squad.squadId"
        :match-id="match.match.id"
        :title="`J${match.match.matchday} · ${fixture(match.match)}`"
        class="mt-4"
        @changed="emit('changed')"
      />
    </template>
  </div>
</template>
