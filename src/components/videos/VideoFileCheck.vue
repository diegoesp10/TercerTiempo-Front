<script setup lang="ts">
import { computed } from 'vue';
import type { ClubStorageDto } from '@/types/api';
import { formatStorage } from '@/utils/format';
import type { VideoFileInfo } from '@/utils/videoFileInfo';
import { codecLabels, containerLabels, formatVideoDuration, resolutionLabel, verdictOf, type CheckState, type VideoCheck } from '@/components/videos/videoChecks';

// Ficha del archivo elegido antes de subirlo: si es apto o no, cada requisito (obligatorio o recomendado) con lo que tiene
// el archivo, y lo que ocupa frente al espacio de vídeo que le queda al club. Todo sale de leer el archivo en el
// navegador: no se manda a ningún sitio hasta que se pulsa «Subir vídeo» (los botones van en el hueco del final).
const props = defineProps<{
  file: File;
  /** null mientras se lee. */
  info: VideoFileInfo | null;
  checks: VideoCheck[];
  space: ClubStorageDto | null;
  /** Es la subida que se quedó a medias: su sitio ya está reservado y cuenta como ocupado. */
  resuming: boolean;
  /** Lo que libera la subida a medias que se descarta si se sube este otro archivo. */
  released: number;
}>();

const verdict = computed<CheckState | null>(() => (props.info ? verdictOf(props.checks) : null));

const verdictView: Record<CheckState, { icon: string; title: string; box: string }> = {
  ok: { icon: 'circle-check', title: 'Apto para subir', box: 'border-success-line bg-success-soft text-success-strong' },
  warn: { icon: 'triangle-exclamation', title: 'Apto, con avisos', box: 'border-warning-line bg-warning-soft text-warning-strong' },
  fail: { icon: 'circle-xmark', title: 'No apto', box: 'border-danger-line bg-danger-soft text-danger-strong' },
};
const stateIcon: Record<CheckState, string> = { ok: 'circle-check', warn: 'triangle-exclamation', fail: 'circle-xmark' };
const stateTone: Record<CheckState, string> = { ok: 'text-success', warn: 'text-warning', fail: 'text-danger' };
const stateLabel: Record<CheckState, string> = { ok: 'Cumple', warn: 'Aviso', fail: 'No cumple' };

const subtitle = computed(() => {
  if (!verdict.value) return 'Comprobando el formato, la imagen y lo que ocupa. El archivo no sale de tu equipo.';
  const failed = props.checks.filter((c) => c.state === 'fail').length;
  const warned = props.checks.filter((c) => c.state === 'warn').length;
  if (verdict.value === 'fail') {
    return failed === 1 ? 'Le falta un requisito obligatorio: corrígelo y vuelve a elegirlo.' : `Le faltan ${failed} requisitos obligatorios: corrígelos y vuelve a elegirlo.`;
  }
  if (verdict.value === 'warn') return `Cumple lo obligatorio. ${warned === 1 ? 'Tiene un aviso' : `Tiene ${warned} avisos`}, pero se puede subir igual.`;
  return 'Cumple todos los requisitos: ya puedes subirlo.';
});

// Los obligatorios cuentan como cumplidos también con aviso (se puede subir); los recomendados, solo si están bien.
const groups = computed(() => {
  const required = props.checks.filter((c) => c.required);
  const recommended = props.checks.filter((c) => !c.required);
  return [
    { title: 'Obligatorio para subirlo', items: required, passed: required.filter((c) => c.state !== 'fail').length },
    { title: 'Recomendado', items: recommended, passed: recommended.filter((c) => c.state === 'ok').length },
  ].filter((g) => g.items.length > 0);
});

const facts = computed(() => {
  const info = props.info;
  if (!info) return [{ icon: 'hard-drive', text: formatStorage(props.file.size) }];
  const list: { icon: string; text: string }[] = [];
  const format = info.codec && info.container !== 'webm' ? `${containerLabels[info.container]} · ${codecLabels[info.codec]}` : containerLabels[info.container];
  list.push({ icon: 'video', text: format });
  const size = resolutionLabel(info);
  if (size) list.push({ icon: 'desktop', text: info.frameRate ? `${size} · ${Math.round(info.frameRate)} fps` : size });
  if (info.durationSeconds) list.push({ icon: 'clock', text: formatVideoDuration(info.durationSeconds) });
  list.push({ icon: 'hard-drive', text: formatStorage(props.file.size) });
  return list;
});

// Barra del espacio del club: lo que ya ocupan sus vídeos, lo que ocupará este y lo que quedará libre (o lo que falta).
// Al reanudar, este vídeo ya está dentro de lo ocupado (se reservó al empezar), así que se pinta aparte de lo demás.
const bar = computed(() => {
  const space = props.space;
  if (!space || space.limitBytes <= 0) return null;
  const limit = space.limitBytes;
  const incoming = props.file.size;
  const used = Math.max(0, space.usedBytes - props.released - (props.resuming ? incoming : 0));
  const free = Math.max(0, limit - used);
  const fits = props.resuming || incoming <= free;
  const pct = (bytes: number) => Math.min(100, (bytes / limit) * 100);
  const usedPct = pct(used);
  return {
    limit,
    used,
    incoming,
    fits,
    after: Math.max(0, free - incoming),
    missing: Math.max(0, incoming - free),
    usedPct: used > 0 ? Math.max(usedPct, 1) : 0,
    filePct: Math.max(Math.min(100 - usedPct, pct(incoming)), 1.5),
  };
});
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Comprobación del archivo">
    <header class="flex items-start gap-3 border-b px-4 py-3.5 sm:px-5" :class="verdict ? verdictView[verdict].box : 'border-line bg-surface-2 text-slate-700'" role="status" aria-live="polite">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface">
        <Icon v-if="!verdict" icon="spinner" class="h-5 w-5 animate-spin text-slate-400" />
        <Icon v-else :icon="verdictView[verdict].icon" class="h-5 w-5" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-base font-bold leading-tight">{{ verdict ? verdictView[verdict].title : 'Leyendo el archivo…' }}</p>
        <p class="mt-0.5 text-xs">{{ subtitle }}</p>
      </div>
    </header>

    <div class="space-y-4 px-4 py-4 sm:px-5">
      <div>
        <p class="break-all text-sm font-semibold text-slate-900">{{ file.name }}</p>
        <ul class="mt-2 flex flex-wrap gap-1.5">
          <li v-for="fact in facts" :key="fact.text" class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700">
            <Icon :icon="fact.icon" class="h-3 w-3 text-slate-400" />{{ fact.text }}
          </li>
        </ul>
      </div>

      <div v-if="verdict" class="grid gap-3 lg:grid-cols-2">
        <div v-for="group in groups" :key="group.title" class="min-w-0 rounded-xl border border-line">
          <p class="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-2xs font-semibold uppercase tracking-wide text-slate-500">
            <span>{{ group.title }}</span>
            <span class="shrink-0 whitespace-nowrap font-figures normal-case tracking-normal">{{ group.passed }} de {{ group.items.length }}</span>
          </p>
          <ul class="divide-y divide-line">
            <li v-for="check in group.items" :key="check.key" class="flex items-start gap-2.5 px-3 py-2.5">
              <Icon :icon="stateIcon[check.state]" class="mt-0.5 h-4 w-4 shrink-0" :class="stateTone[check.state]" />
              <div class="min-w-0">
                <p class="text-sm font-medium text-slate-900"><span class="sr-only">{{ stateLabel[check.state] }}: </span>{{ check.rule }}</p>
                <p class="break-words text-xs text-slate-600">{{ check.detail }}</p>
              </div>
            </li>
          </ul>
        </div>
      </div>

      <div v-if="verdict && bar" class="rounded-xl border border-line px-3 py-3">
        <p class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span class="text-sm font-semibold text-slate-900"><Icon icon="hard-drive" class="mr-1.5 h-3.5 w-3.5 text-slate-400" />Espacio de vídeo del club</span>
          <span class="text-xs text-slate-500">{{ formatStorage(bar.limit) }} en total, para todos sus equipos</span>
        </p>
        <div
          class="mt-2.5 flex h-3 overflow-hidden rounded-full bg-surface-3"
          role="img"
          :aria-label="bar.fits
            ? `Ocupado ${formatStorage(bar.used)}, este vídeo ${formatStorage(bar.incoming)} y libres después ${formatStorage(bar.after)} de ${formatStorage(bar.limit)}`
            : `Ocupado ${formatStorage(bar.used)}; este vídeo ocupa ${formatStorage(bar.incoming)} y faltan ${formatStorage(bar.missing)}`"
        >
          <div class="h-full bg-slate-400" :style="{ width: `${bar.usedPct}%` }" />
          <div class="h-full border-l-2 border-surface" :class="bar.fits ? 'bg-brand-500' : 'bg-danger'" :style="{ width: `${bar.filePct}%` }" />
        </div>
        <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <li class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-slate-400" />Ya ocupado <strong class="font-figures text-slate-900">{{ formatStorage(bar.used) }}</strong></li>
          <li class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full" :class="bar.fits ? 'bg-brand-500' : 'bg-danger'" />Este vídeo
            <strong class="font-figures text-slate-900">{{ formatStorage(bar.incoming) }}</strong><template v-if="resuming"> (ya reservado)</template>
          </li>
          <li class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full border border-line bg-surface-3" />{{ bar.fits ? 'Libre después' : 'Faltan' }}
            <strong class="font-figures" :class="bar.fits ? 'text-slate-900' : 'text-danger'">{{ formatStorage(bar.fits ? bar.after : bar.missing) }}</strong>
          </li>
        </ul>
      </div>

      <slot />
    </div>
  </section>
</template>
