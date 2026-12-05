<script setup lang="ts">
import TeamCrest from '@/components/teams/TeamCrest.vue';

/**
 * El equipo de un evento en los calendarios que juntan varios (la agenda del club y la del técnico con más de una
 * plantilla): su escudo, sin círculo, y al lado lo que lo distingue si comparte escudo con otro («B», ver teamMarks.ts).
 * El nombre entero va en la ayuda y en el texto alternativo del escudo.
 */
defineProps<{ team: { name: string; shortName: string; crestUrl: string | null; mark?: string | null } }>();
</script>

<template>
  <span class="inline-flex min-w-0 shrink-0 items-center gap-0.5" :title="team.name">
    <TeamCrest bare size="xs" :src="team.crestUrl" :name="team.name" :short-name="team.shortName" />
    <span v-if="team.mark" class="max-w-[4.5rem] truncate text-2xs font-bold leading-none" aria-hidden="true">{{ team.mark }}</span>
  </span>
</template>
