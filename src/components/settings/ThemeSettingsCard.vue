<script setup lang="ts">
import { computed } from 'vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import { useSettingsStore, type ThemePreference } from '@/stores/settings';

// Tema de la app (se guarda en el dispositivo). Es el único sitio donde se cambia: lo usan «Ajustes» (club, cuerpo
// técnico y administrador) y «Mi perfil» del jugador; la cabecera ya no lleva el botón.
const settings = useSettingsStore();

const themes: readonly ChoiceOption<ThemePreference>[] = [
  { value: 'light', label: 'Claro', icon: 'sun' },
  { value: 'dark', label: 'Oscuro', icon: 'moon' },
  { value: 'system', label: 'Como el sistema', icon: 'desktop' },
];

const descriptions: Record<ThemePreference, string> = {
  light: 'Fondo claro, para trabajar de día o con mucha luz.',
  dark: 'Fondo oscuro, el tema por defecto de Tercer Tiempo.',
  system: 'Sigue la preferencia de tu dispositivo y cambia con ella.',
};

const theme = computed({
  get: () => settings.theme,
  set: (value: ThemePreference) => settings.setTheme(value),
});
</script>

<template>
  <section class="card">
    <h2 class="flex items-center gap-2 text-lg font-bold text-slate-900"><Icon icon="palette" class="h-4 w-4 text-slate-500" />Apariencia</h2>
    <p class="mt-1 text-sm text-slate-500">Elige el tema de la aplicación. Se guarda en este dispositivo.</p>

    <ChoiceToggle v-model="theme" :options="themes" label="Tema" min-item="6.5rem" class="mt-4" />

    <p class="mt-3 text-sm text-slate-600">{{ descriptions[settings.theme] }}</p>
    <p class="mt-1 text-xs text-slate-500">Tema en uso: <strong>{{ settings.isDark ? 'oscuro' : 'claro' }}</strong>.</p>
  </section>
</template>
