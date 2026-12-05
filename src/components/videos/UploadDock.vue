<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMediaQuery, useResizeObserver } from '@vueuse/core';
import { useRouter } from 'vue-router';
import Alert from '@/components/ui/Alert.vue';
import { confirmDialog } from '@/composables/useConfirm';
import { useConsentStore } from '@/stores/consent';
import { useVideoUploadStore } from '@/stores/videoUpload';
import { formatStorage, videoPartLabels } from '@/utils/format';
import { formatVideoDuration } from '@/components/videos/videoChecks';

// Panel flotante de la subida de un vídeo: está en todas las páginas (va en AppShell) mientras haya una subida, así se
// puede seguir usando la app y ver el avance. Abajo a la izquierda en pantallas anchas (a la derecha va el aviso de
// carga) y a lo ancho en el móvil, donde empuja hacia arriba ese aviso. Se pliega a una línea con su barra.
const upload = useVideoUploadStore();
const consent = useConsentStore();
const router = useRouter();

const job = computed(() => upload.job);
const narrow = useMediaQuery('(max-width: 639px)');

const panel = ref<HTMLElement | null>(null);
useResizeObserver(panel, (entries) => {
  const height = narrow.value ? Math.ceil(entries[0]?.contentRect.height ?? 0) + 16 : 0;
  document.documentElement.style.setProperty('--upload-dock-offset', `${height}px`);
});
watch(job, (value) => { if (!value) document.documentElement.style.removeProperty('--upload-dock-offset'); });

const title = computed(() => {
  switch (upload.status) {
    case 'uploading': return 'Subiendo el vídeo';
    case 'paused': return 'Subida en pausa';
    case 'finishing': return 'Guardando el vídeo';
    case 'done': return 'Vídeo subido';
    case 'failed': return 'No se ha podido subir';
    default: return 'Subida de vídeo';
  }
});
const icon = computed(() => (upload.status === 'done' ? 'circle-check' : upload.status === 'failed' ? 'triangle-exclamation' : upload.status === 'paused' ? 'pause' : 'cloud-arrow-up'));
const tone = computed(() => (upload.status === 'done' ? 'text-success' : upload.status === 'failed' ? 'text-danger' : upload.status === 'paused' ? 'text-warning' : 'text-brand-500'));
const sheetLink = (tab: string, extra: Record<string, string> = {}) =>
  job.value ? { name: 'sheet', params: { squadId: job.value.squadId, matchId: job.value.matchId }, query: { tab, ...extra } } : '/';

async function cancel() {
  if (!job.value) return;
  const sent = upload.sentBytes > 0 ? ` Se borra lo que ya ha llegado (${formatStorage(upload.sentBytes)} de ${formatStorage(job.value.file.size)}).` : '';
  const ok = await confirmDialog({
    title: 'Cancelar la subida',
    message: `Dejas de subir el vídeo de ${job.value.matchTitle}.${sent}`,
    confirmLabel: 'Cancelar la subida',
    cancelLabel: 'Seguir subiendo',
    danger: true,
  });
  if (ok) await upload.cancel();
}

function share() {
  void router.push(sheetLink('pases', { pase: 'video' }));
  upload.dismiss();
}
</script>

<template>
  <Transition name="dock">
    <section
      v-if="job"
      ref="panel"
      class="fixed inset-x-2 z-44 overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:left-4 sm:right-auto sm:w-[25rem]"
      :class="consent.bannerVisible ? 'bottom-[calc(var(--cookie-panel-h,0px)+1rem)] sm:bottom-[calc(var(--cookie-panel-h,0px)+1.5rem)] lg:bottom-4' : 'bottom-2 sm:bottom-4'"
      aria-label="Subida de vídeo"
    >
      <header class="flex items-center gap-3 px-4 py-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2" :class="tone">
          <Icon v-if="upload.status === 'finishing'" icon="spinner" class="h-4 w-4 animate-spin" />
          <Icon v-else :icon="icon" class="h-4 w-4" :class="upload.status === 'uploading' ? 'animate-pulse' : ''" />
        </span>
        <div class="min-w-0 flex-1" role="status" aria-live="polite">
          <p class="text-sm font-semibold text-slate-900">
            {{ title }}<span v-if="upload.active" class="ml-1.5 font-figures tabular-nums text-slate-500">{{ upload.percent }} %</span>
          </p>
          <p class="break-words text-xs text-slate-500">{{ job.matchTitle }} · {{ videoPartLabels[job.part].toLowerCase() }}</p>
        </div>
        <button
          type="button"
          class="btn-ghost btn-sm shrink-0 px-2"
          :aria-expanded="!upload.minimized"
          :aria-label="upload.minimized ? 'Desplegar la subida' : 'Plegar la subida'"
          :title="upload.minimized ? 'Desplegar' : 'Plegar'"
          @click="upload.minimized = !upload.minimized"
        >
          <Icon :icon="upload.minimized ? 'chevron-up' : 'chevron-down'" class="h-3.5 w-3.5" />
        </button>
        <button v-if="!upload.active" type="button" class="btn-ghost btn-sm shrink-0 px-2" aria-label="Cerrar" title="Cerrar" @click="upload.dismiss()">
          <Icon icon="xmark" class="h-3.5 w-3.5" />
        </button>
      </header>

      <div v-if="upload.active" class="h-1 bg-surface-3" role="progressbar" :aria-valuenow="upload.percent" aria-valuemin="0" aria-valuemax="100" aria-label="Avance de la subida">
        <div class="h-full transition-[width] duration-300" :class="upload.status === 'paused' ? 'bg-warning' : 'bg-brand-500'" :style="{ width: `${upload.percent}%` }" />
      </div>

      <div v-if="!upload.minimized" class="space-y-3 px-4 pb-4 pt-3 text-sm">
        <template v-if="upload.active">
          <p class="break-words text-xs text-slate-500">{{ job.file.name }}</p>
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
            <span class="text-slate-600"><strong class="font-figures text-slate-900">{{ formatStorage(upload.sentBytes) }}</strong> de {{ formatStorage(job.file.size) }}</span>
            <span v-if="upload.status === 'uploading' && upload.speed > 0" class="tabular-nums text-slate-500">
              {{ formatStorage(upload.speed) }}/s<template v-if="upload.remainingSeconds !== null"> · quedan {{ formatVideoDuration(upload.remainingSeconds) }}</template>
            </span>
            <span v-else-if="upload.status === 'finishing'" class="text-slate-500">Comprobando el archivo</span>
          </div>
          <p v-if="upload.status !== 'finishing'" class="text-xs text-slate-500">
            <template v-if="upload.status === 'paused'">Sigue desde el último trozo que llegó cuando la reanudes.</template>
            <template v-else>Puedes seguir usando Atilen mientras sube; no cierres ni recargues esta pestaña.</template>
          </p>
          <Alert v-if="upload.error" kind="warning">{{ upload.error }}</Alert>
          <div v-if="upload.status !== 'finishing'" class="flex flex-wrap gap-2">
            <button v-if="upload.status === 'uploading'" type="button" class="btn-secondary btn-sm" :disabled="!upload.session" @click="upload.pause()">
              <Icon icon="pause" class="mr-1.5 h-3 w-3" />Pausar
            </button>
            <button v-else type="button" class="btn-primary btn-sm" @click="upload.resume()"><Icon icon="play" class="mr-1.5 h-3 w-3" />Reanudar</button>
            <button type="button" class="btn-ghost-danger btn-sm" @click="cancel">Cancelar la subida</button>
          </div>
        </template>

        <template v-else-if="upload.status === 'done' && upload.result">
          <p class="break-words font-medium text-slate-900">{{ upload.result.title }}</p>
          <p class="text-xs text-slate-500">
            Ya lo ve tu plantilla. El servidor mira si comprimirlo (sin bajar de 1080p) lo aligera y mientras tanto se ve tal
            cual. Para que lo vea alguien de fuera, dale un pase.
          </p>
          <div class="flex flex-wrap gap-2">
            <RouterLink :to="sheetLink('video')" class="btn-secondary btn-sm" @click="upload.dismiss()"><Icon icon="play" class="mr-1.5 h-3 w-3" />Ver el vídeo</RouterLink>
            <button type="button" class="btn-primary btn-sm" @click="share"><Icon icon="ticket" class="mr-1.5 h-3 w-3" />Generar un pase</button>
          </div>
        </template>

        <template v-else-if="upload.status === 'failed'">
          <Alert kind="error">{{ upload.error }}</Alert>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-primary btn-sm" @click="upload.resume()"><Icon icon="rotate-right" class="mr-1.5 h-3 w-3" />Reintentar</button>
            <RouterLink :to="sheetLink('video')" class="btn-ghost btn-sm" @click="upload.dismiss()">Ir al partido</RouterLink>
          </div>
        </template>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.dock-enter-active,
.dock-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.dock-enter-from,
.dock-leave-to {
  opacity: 0;
  transform: translateY(0.75rem);
}
@media (prefers-reduced-motion: reduce) {
  .dock-enter-active,
  .dock-leave-active {
    transition: none;
  }
}
</style>
