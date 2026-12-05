<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Spinner from '@/components/ui/Spinner.vue';
import type { FederationContactDto } from '@/types/reschedules';
import { formatKickoff } from '@/utils/format';

/**
 * El correo de la federación de cada ámbito: adonde la app manda los cambios de horario que acuerdan dos clubes de sus
 * ligas (con copia y respuesta a los dos clubes). Sin correo, los clubes imprimen el acuerdo y lo presentan ellos.
 */
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ unauthorized: [] }>();

const contacts = ref<FederationContactDto[] | null>(null);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);
const saving = ref<string | null>(null);
const drafts = reactive<Record<string, { email: string; name: string }>>({});

function fill(list: FederationContactDto[]) {
  contacts.value = list;
  for (const c of list) drafts[c.territoryId] = { email: c.email ?? '', name: c.name ?? '' };
}

async function guard<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    error.value = null;
    return await action();
  } catch (e) {
    if ((e as { status?: number }).status === 401) emit('unauthorized');
    else error.value = errorMessage(e);
    return undefined;
  }
}

async function load() {
  const list = await guard(() => adminApi.federationContacts(props.token));
  if (list) fill(list);
}

const changed = (c: FederationContactDto) =>
  (drafts[c.territoryId]?.email.trim() ?? '') !== (c.email ?? '') || (drafts[c.territoryId]?.name.trim() ?? '') !== (c.name ?? '');

async function save(c: FederationContactDto, remove = false) {
  const draft = drafts[c.territoryId];
  if (!draft) return;
  saving.value = c.territoryId;
  notice.value = null;
  const email = remove ? null : draft.email.trim() || null;
  const list = await guard(() => adminApi.setFederationContact(props.token, c.territoryId, email, remove ? null : draft.name.trim() || null));
  saving.value = null;
  if (!list) return;
  fill(list);
  notice.value = email ? `Guardado el correo de la federación de ${c.territoryName}.` : `${c.territoryName} se queda sin correo de la federación.`;
}

onMounted(load);
</script>

<template>
  <section class="card">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="text-base font-semibold text-slate-900">Correos de la federación</h2>
      <InfoTip label="Para qué sirven los correos de la federación">
        Cuando los dos clubes de un partido acuerdan otra fecha y hora, la app manda el acuerdo al correo del ámbito de su liga,
        con copia a los dos clubes y con las respuestas dirigidas a ellos. Los mensajes que se escriben los clubes no se mandan.
        Sin correo, los clubes imprimen el acuerdo y lo presentan ellos en la federación.
      </InfoTip>
    </div>

    <Alert v-if="error" kind="error" class="mt-4">{{ error }}</Alert>
    <Alert v-if="notice" kind="success" class="mt-4">{{ notice }}</Alert>
    <Spinner v-if="!contacts && !error" />

    <ul v-if="contacts" class="mt-4 divide-y divide-line">
      <li v-for="c in contacts" :key="c.territoryId" class="py-4 first:pt-0 last:pb-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-semibold text-slate-900">{{ c.territoryName }}</h3>
          <Badge :tone="c.email ? 'green' : 'slate'">{{ c.email ? 'Con correo' : 'Sin correo' }}</Badge>
          <span v-if="c.updatedAt" class="text-xs text-slate-500">Cambiado el {{ formatKickoff(c.updatedAt) }}</span>
        </div>
        <form v-if="drafts[c.territoryId]" class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" @submit.prevent="save(c)">
          <label class="block min-w-0">
            <span class="label">Correo</span>
            <input v-model="drafts[c.territoryId]!.email" type="email" class="input" maxlength="256" placeholder="competicion@federacion.es" autocomplete="off" />
          </label>
          <label class="block min-w-0">
            <span class="label">A la atención de <span class="font-normal text-slate-500">(opcional)</span></span>
            <input v-model="drafts[c.territoryId]!.name" type="text" class="input" maxlength="120" placeholder="Comité de Competición" autocomplete="off" />
          </label>
          <div class="flex flex-wrap gap-2">
            <button type="submit" class="btn-primary btn-sm" :disabled="saving !== null || !changed(c)">
              <Icon v-if="saving === c.territoryId" icon="spinner" spin class="mr-1.5 h-3 w-3" />Guardar
            </button>
            <button v-if="c.email" type="button" class="btn-ghost btn-sm" :disabled="saving !== null" @click="save(c, true)">Quitar</button>
          </div>
        </form>
      </li>
    </ul>
  </section>
</template>
