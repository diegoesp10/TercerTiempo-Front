<script setup lang="ts">
import { computed, ref } from 'vue';
import { api } from '@/api';
import { ApiError, errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import Badge from '@/components/ui/Badge.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import InfoTip from '@/components/ui/InfoTip.vue';
import Spinner from '@/components/ui/Spinner.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useLivePoll } from '@/composables/useLivePoll';
import type { MatchRescheduleDto, MatchRescheduleViewDto } from '@/types/reschedules';
import { formatKickoff } from '@/utils/format';
import { downloadRescheduleAgreement } from '@/utils/rescheduleAgreement';
import RescheduleConversation from './RescheduleConversation.vue';
import RescheduleProposalForm from './RescheduleProposalForm.vue';
import { rescheduleStatusLabels, rescheduleStatusTone } from './reschedule';

/**
 * Cambio de horario de un partido: la cuenta del club o un técnico con licencia de uno de los dos equipos propone otra
 * fecha y hora; el otro equipo la acepta, propone otra o la rechaza, y entre medias se escriben. Con acuerdo, la app lo
 * manda a la federación (o se descarga para presentarlo a mano). La fecha del partido no cambia aquí: la cambia la
 * federación en el calendario de la liga, y entonces la solicitud pasa sola a «Aplicado». El administrador solo mira.
 */
const props = defineProps<{ matchId: string }>();
const emit = defineEmits<{ changed: [view: MatchRescheduleViewDto] }>();

const view = ref<MatchRescheduleViewDto | null>(null);
const loadError = ref<string | null>(null);
const actionError = ref<string | null>(null);
const busy = ref<string | null>(null);
const proposing = ref(false);
const message = ref('');
let actions = 0;

function show(fresh: MatchRescheduleViewDto) {
  view.value = fresh;
  emit('changed', fresh);
}

async function load(silent = false) {
  try {
    loadError.value = null;
    show(await api.reschedules.get(props.matchId, silent));
  } catch (e) {
    if (!silent) loadError.value = errorMessage(e);
  }
}
void load();

// En directo: cada 15 s se pregunta solo por la huella y, si ha cambiado (una propuesta, un mensaje, una decisión, que el
// calendario cambie el partido), se vuelve a pedir entera sin barra de carga. Lo que se está escribiendo no se pierde.
const LIVE_EVERY_MS = 15_000;
const live = computed(() => !!view.value && busy.value === null);
useLivePoll(async () => {
  const current = view.value;
  if (!current) return;
  const started = actions;
  const { stamp } = await api.reschedules.stamp(props.matchId);
  if (stamp === current.stamp || started !== actions) return;
  const fresh = await api.reschedules.get(props.matchId, true);
  if (started === actions && view.value === current) show(fresh);
}, LIVE_EVERY_MS, live);

async function act(key: string, run: () => Promise<MatchRescheduleViewDto>, after?: () => void) {
  actions++;
  busy.value = key;
  actionError.value = null;
  try {
    show(await run());
    after?.();
  } catch (e) {
    actionError.value = errorMessage(e);
    // Otro lo ha cambiado entretanto (una propuesta nueva, ya aceptada...): se enseña como está ahora.
    if (e instanceof ApiError && e.status === 409) await load(true);
  } finally {
    busy.value = null;
  }
}

const active = computed(() => view.value?.active ?? null);
const readOnly = computed(() => !!view.value && view.value.myTeamId === null);
const kickoffNow = computed(() => (view.value ? formatKickoff(view.value.match.kickoffAt) : ''));
const postponed = computed(() => view.value?.match.status === 'Postponed');
const requestedByMe = computed(() => !!active.value && active.value.requestedByTeamId === view.value?.myTeamId);
const otherTeamName = computed(() => {
  const r = active.value;
  if (!r || !view.value?.myTeamId) return '';
  return r.requestedByTeamId === view.value.myTeamId ? r.respondingTeamName : r.requestedByTeamName;
});
const proposal = computed(() => active.value?.currentProposal ?? null);
const proposalTeam = computed(() => {
  const r = active.value;
  if (!r || !proposal.value) return '';
  return proposal.value.teamId === r.requestedByTeamId ? r.requestedByTeamName : r.respondingTeamName;
});

function open(kickoffAt: string, text: string | null) {
  void act('open', () => api.reschedules.open(props.matchId, kickoffAt, text), () => { proposing.value = false; });
}

function propose(kickoffAt: string, text: string | null) {
  const r = active.value;
  if (!r) return;
  void act('propose', () => api.reschedules.propose(props.matchId, r.id, kickoffAt, text), () => { proposing.value = false; });
}

async function accept() {
  const r = active.value;
  const p = proposal.value;
  if (!r || !p?.kickoffAt || !view.value) return;
  const federation = view.value.federationConfigured
    ? `La app manda el acuerdo a la federación${view.value.federationName ? ` (${view.value.federationName})` : ''}, con copia a los dos clubes.`
    : 'Después tendréis que presentar el acuerdo en la federación: lo podréis descargar en PDF.';
  const ok = await confirmDialog({
    title: 'Aceptar el cambio de horario',
    message: `Queda acordado jugarlo el ${formatKickoff(p.kickoffAt)}. ${federation} La fecha del partido cambia cuando la federación la cambie en el calendario de la liga.`,
    confirmLabel: 'Aceptar el cambio',
  });
  if (ok) void act('accept', () => api.reschedules.accept(props.matchId, r.id, p.id));
}

async function end() {
  const r = active.value;
  if (!r) return;
  const withdraw = requestedByMe.value;
  const ok = await confirmDialog({
    title: withdraw ? 'Retirar la solicitud' : 'Rechazar el cambio de horario',
    message: withdraw
      ? 'Se cierra la solicitud y el partido se queda como estaba. Si escribes un motivo en el cuadro de mensajes antes de retirarla, se envía con ella.'
      : `Se cierra la solicitud de ${r.requestedByTeamName} y el partido se queda como estaba. Si escribes un motivo en el cuadro de mensajes antes de rechazarla, se envía con ella.`,
    confirmLabel: withdraw ? 'Retirar la solicitud' : 'Rechazar el cambio',
    danger: true,
  });
  if (!ok) return;
  const reason = message.value.trim() || null;
  void act('end', () => api.reschedules.end(props.matchId, r.id, reason), () => { message.value = ''; });
}

async function cancel() {
  const r = active.value;
  if (!r?.agreedKickoffAt) return;
  const ok = await confirmDialog({
    title: 'Anular el acuerdo',
    message: r.federationSentAt
      ? `Se anula el acuerdo para jugar el ${formatKickoff(r.agreedKickoffAt)}. Ya estaba en la federación: avisadla vosotros de que queda sin efecto.`
      : `Se anula el acuerdo para jugar el ${formatKickoff(r.agreedKickoffAt)} y el partido se queda como estaba.`,
    confirmLabel: 'Anular el acuerdo',
    danger: true,
  });
  if (!ok) return;
  const reason = message.value.trim() || null;
  void act('cancel', () => api.reschedules.cancel(props.matchId, r.id, reason), () => { message.value = ''; });
}

async function send() {
  const r = active.value;
  if (!r || !view.value) return;
  const ok = await confirmDialog({
    title: 'Enviar el acuerdo a la federación',
    message: `Se manda por correo a ${view.value.federationName ?? 'la federación'}, con copia a los dos clubes; sus respuestas os llegarán a los dos.`,
    confirmLabel: 'Enviar',
  });
  if (ok) void act('send', () => api.reschedules.send(props.matchId, r.id));
}

async function presented() {
  const r = active.value;
  if (!r) return;
  const ok = await confirmDialog({
    title: 'Ya está presentado',
    message: 'Queda apuntado que tu club ha presentado el acuerdo en la federación. El otro equipo recibe el aviso.',
    confirmLabel: 'Apuntarlo',
  });
  if (ok) void act('presented', () => api.reschedules.presented(props.matchId, r.id));
}

function say() {
  const r = active.value;
  const text = message.value.trim();
  if (!r || !text) return;
  void act('say', () => api.reschedules.say(props.matchId, r.id, text), () => { message.value = ''; });
}

const downloading = ref(false);
async function download(r: MatchRescheduleDto) {
  if (!view.value) return;
  downloading.value = true;
  try {
    await downloadRescheduleAgreement(view.value, r);
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    downloading.value = false;
  }
}

const pastTitle = (r: MatchRescheduleDto) => `Pedido por ${r.requestedByTeamName} el ${formatKickoff(r.createdAt)}`;
</script>

<template>
  <Spinner v-if="!view && !loadError" />
  <Alert v-else-if="loadError" kind="error">{{ loadError }}</Alert>

  <div v-else-if="view" class="space-y-4">
    <section class="card">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="flex items-center gap-2 text-base font-semibold text-slate-900">
            Cambio de horario
            <InfoTip label="Cómo funciona el cambio de horario">
              Cualquiera de los dos equipos (la cuenta del club o un técnico con licencia) propone otra fecha y hora. El otro equipo
              la acepta, propone otra o la rechaza, y entre medias os podéis escribir. Cuando uno acepta la propuesta del otro hay
              acuerdo:
              <template v-if="view.federationConfigured">la app lo manda por correo a la federación ({{ view.federationName }}), con copia a los dos clubes y con sus respuestas dirigidas a vosotros.</template>
              <template v-else>esta liga no tiene todavía el correo de la federación en la app, así que lo descargáis en PDF y lo presentáis vosotros.</template>
              La fecha del partido no cambia en la app hasta que la federación la cambie en el calendario de la liga. Los mensajes
              entre los clubes nunca se mandan a la federación.
            </InfoTip>
          </h2>
          <p class="mt-1 text-sm text-slate-600">
            {{ postponed ? 'Aplazado' : 'Ahora' }}: <strong class="text-slate-900">{{ kickoffNow }}</strong>
            <span v-if="view.competitionName" class="text-slate-500"> · {{ view.competitionName }}</span>
          </p>
        </div>
        <Badge v-if="active" :tone="rescheduleStatusTone[active.status]">{{ rescheduleStatusLabels[active.status] }}</Badge>
      </div>

      <Alert v-if="actionError" kind="error" class="mt-4">{{ actionError }}</Alert>

      <!-- Sin solicitud abierta: pedir una, o por qué no se puede -->
      <template v-if="!active">
        <Alert v-if="readOnly" kind="info" class="mt-4">Lo piden y lo contestan el club y el cuerpo técnico de los dos equipos; desde aquí solo se consulta.</Alert>
        <Alert v-else-if="!view.canRequest && view.cannotRequestMessage" kind="info" class="mt-4">{{ view.cannotRequestMessage }}</Alert>
        <template v-else-if="view.canRequest">
          <RescheduleProposalForm
            v-if="proposing"
            class="mt-4"
            title="Proponer otra fecha y hora"
            submit-label="Enviar la propuesta"
            :current-kickoff-at="view.match.kickoffAt"
            :postponed="postponed"
            :busy="busy === 'open'"
            @submit="open"
            @cancel="proposing = false"
          />
          <div v-else class="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-slate-600">¿Os viene mal la fecha? Propón otra al otro equipo.</p>
            <button type="button" class="btn-primary btn-sm" @click="proposing = true">
              <Icon icon="clock-rotate-left" class="mr-1.5 h-3 w-3" />Pedir un cambio de horario
            </button>
          </div>
        </template>
      </template>

      <!-- En negociación: la propuesta que está sobre la mesa y qué hacer con ella -->
      <template v-else-if="active.status === 'Negotiating' && proposal?.kickoffAt">
        <div class="mt-4 rounded-xl border px-4 py-3" :class="active.awaitingMe ? 'border-warning-line bg-warning-soft' : 'border-line bg-surface-2'">
          <p class="text-xs font-semibold uppercase tracking-wide" :class="active.awaitingMe ? 'text-warning-strong' : 'text-slate-500'">
            {{ proposal.mine ? 'Tu propuesta' : `Propuesta de ${proposalTeam}` }}
          </p>
          <p class="mt-1 text-lg font-semibold text-slate-900">{{ formatKickoff(proposal.kickoffAt) }}</p>
          <p class="text-xs text-slate-600">En lugar del {{ formatKickoff(active.originalKickoffAt) }}</p>
          <p v-if="active.awaitingMe" class="mt-2 text-sm font-medium text-warning-strong">
            <Icon icon="triangle-exclamation" class="mr-1 h-3 w-3" />Te toca contestar: acéptala, propón otra fecha y hora o recházala.
          </p>
          <p v-else-if="!readOnly" class="mt-2 text-sm text-slate-600">
            <Icon icon="hourglass-half" class="mr-1 h-3 w-3 text-slate-500" />Esperando la respuesta de {{ otherTeamName }}.
          </p>
        </div>

        <RescheduleProposalForm
          v-if="proposing"
          class="mt-4"
          :title="active.awaitingMe ? 'Proponer otra fecha y hora' : 'Cambiar tu propuesta'"
          submit-label="Enviar la propuesta"
          :current-kickoff-at="view.match.kickoffAt"
          :postponed="postponed"
          :busy="busy === 'propose'"
          @submit="propose"
          @cancel="proposing = false"
        />
        <div v-else-if="active.canAccept || active.canPropose || active.canEnd" class="mt-4 flex flex-wrap gap-2">
          <button v-if="active.canAccept" type="button" class="btn-primary btn-sm" :disabled="busy !== null" @click="accept">
            <Icon :icon="busy === 'accept' ? 'spinner' : 'handshake'" :spin="busy === 'accept'" class="mr-1.5 h-3 w-3" />Aceptar
          </button>
          <button v-if="active.canPropose" type="button" class="btn-secondary btn-sm" :disabled="busy !== null" @click="proposing = true">
            <Icon icon="clock-rotate-left" class="mr-1.5 h-3 w-3" />{{ active.awaitingMe ? 'Proponer otra' : 'Cambiar mi propuesta' }}
          </button>
          <button v-if="active.canEnd" type="button" class="btn-ghost-danger btn-sm" :disabled="busy !== null" @click="end">
            <Icon :icon="busy === 'end' ? 'spinner' : 'circle-xmark'" :spin="busy === 'end'" class="mr-1.5 h-3 w-3" />{{ requestedByMe ? 'Retirar la solicitud' : 'Rechazar' }}
          </button>
        </div>
      </template>

      <!-- Con acuerdo: falta (o ya está) en la federación -->
      <template v-else-if="active.status === 'Agreed' && active.agreedKickoffAt">
        <div class="mt-4 rounded-xl border border-success-line bg-success-soft px-4 py-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-success-strong">Acordado</p>
          <p class="mt-1 text-lg font-semibold text-slate-900">{{ formatKickoff(active.agreedKickoffAt) }}</p>
          <p class="text-xs text-slate-600">En lugar del {{ formatKickoff(active.originalKickoffAt) }}</p>
        </div>

        <Alert v-if="active.federationSentAt && active.federationSentTo" kind="info" class="mt-4">
          <Icon icon="envelope" class="mr-1.5 h-3 w-3" />Enviado por correo a la federación ({{ active.federationSentTo }}) el {{ formatKickoff(active.federationSentAt) }}.
          Cuando la cambie en el calendario de la liga, el partido pasará a la fecha nueva.
        </Alert>
        <Alert v-else-if="active.federationSentAt" kind="info" class="mt-4">
          <Icon icon="building-columns" class="mr-1.5 h-3 w-3" />Presentado en la federación el {{ formatKickoff(active.federationSentAt) }}.
          Cuando la cambie en el calendario de la liga, el partido pasará a la fecha nueva.
        </Alert>
        <Alert v-else-if="!readOnly" kind="warning" class="mt-4">
          <strong>Falta presentarlo en la federación.</strong>
          <template v-if="active.canSend"> Envíalo por correo desde aquí</template>
          <template v-else> Descarga el acuerdo, firmadlo los dos clubes y presentadlo</template>; después, apúntalo para que lo sepa el otro equipo.
        </Alert>

        <div v-if="!readOnly" class="mt-4 flex flex-wrap gap-2">
          <button v-if="active.canSend" type="button" class="btn-primary btn-sm" :disabled="busy !== null" @click="send">
            <Icon :icon="busy === 'send' ? 'spinner' : 'paper-plane'" :spin="busy === 'send'" class="mr-1.5 h-3 w-3" />Enviar a la federación
          </button>
          <button type="button" class="btn-secondary btn-sm" :disabled="downloading" @click="download(active)">
            <Icon :icon="downloading ? 'spinner' : 'file-pdf'" :spin="downloading" class="mr-1.5 h-3 w-3" />Descargar el acuerdo
          </button>
          <button v-if="active.canMarkPresented" type="button" class="btn-secondary btn-sm" :disabled="busy !== null" @click="presented">
            <Icon :icon="busy === 'presented' ? 'spinner' : 'building-columns'" :spin="busy === 'presented'" class="mr-1.5 h-3 w-3" />Ya lo hemos presentado
          </button>
          <button v-if="active.canCancel" type="button" class="btn-ghost-danger btn-sm" :disabled="busy !== null" @click="cancel">
            <Icon :icon="busy === 'cancel' ? 'spinner' : 'ban'" :spin="busy === 'cancel'" class="mr-1.5 h-3 w-3" />Anular el acuerdo
          </button>
        </div>
      </template>
    </section>

    <!-- La conversación de la solicitud abierta y el cuadro para escribir al otro equipo -->
    <section v-if="active" class="card">
      <h3 class="text-sm font-semibold text-slate-900">Conversación con {{ readOnly ? `${active.requestedByTeamName} y ${active.respondingTeamName}` : otherTeamName }}</h3>
      <RescheduleConversation class="mt-4" :entries="active.entries" :match="view.match" />
      <form v-if="active.canMessage" class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end" @submit.prevent="say">
        <label class="block min-w-0 flex-1">
          <span class="sr-only">Mensaje para {{ otherTeamName }}</span>
          <textarea
            v-model="message"
            rows="2"
            maxlength="1000"
            class="input resize-y"
            :placeholder="`Escribe a ${otherTeamName}`"
            @keydown.enter.exact.prevent="say"
          />
        </label>
        <button type="submit" class="btn-primary btn-sm shrink-0" :disabled="busy !== null || !message.trim()">
          <Icon :icon="busy === 'say' ? 'spinner' : 'paper-plane'" :spin="busy === 'say'" class="mr-1.5 h-3 w-3" />Enviar
        </button>
      </form>
    </section>

    <!-- Las anteriores, cerradas: cada una con su conversación -->
    <section v-if="view.past.length > 0" class="card">
      <h3 class="text-sm font-semibold text-slate-900">Solicitudes anteriores</h3>
      <ul class="mt-3 divide-y divide-line">
        <li v-for="r in view.past" :key="r.id" class="py-3 first:pt-0 last:pb-0">
          <details class="group">
            <summary class="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
              <Icon icon="chevron-right" class="h-3 w-3 text-slate-400 transition-transform group-open:rotate-90" />
              <Badge :tone="rescheduleStatusTone[r.status]">{{ rescheduleStatusLabels[r.status] }}</Badge>
              <span class="min-w-0 text-slate-700">{{ pastTitle(r) }}</span>
              <span v-if="r.agreedKickoffAt" class="text-slate-500">· acordado el {{ formatKickoff(r.agreedKickoffAt) }}</span>
            </summary>
            <RescheduleConversation class="mt-3" :entries="r.entries" :match="view.match" />
          </details>
        </li>
      </ul>
    </section>

    <EmptyState v-if="!active && view.past.length === 0 && readOnly" icon="clock-rotate-left" title="Sin cambios de horario" message="Nadie ha pedido cambiar el horario de este partido." />
  </div>
</template>
