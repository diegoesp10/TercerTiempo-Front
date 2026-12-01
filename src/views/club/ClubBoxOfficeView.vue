<script setup lang="ts">
import BoxOfficeBoard from '@/components/attendance/BoxOfficeBoard.vue';
import Alert from '@/components/ui/Alert.vue';
import PageHeader from '@/components/ui/PageHeader.vue';
import { useAuthStore } from '@/stores/auth';

// La taquilla en directo de un partido para la cuenta del club (la misma pantalla que la del enlace de la puerta).
defineProps<{ matchId: string }>();
const auth = useAuthStore();
</script>

<template>
  <div class="mx-auto max-w-medium">
    <PageHeader title="Taquilla en directo" subtitle="Toca un botón por cada persona que entra. Se guarda al momento y, sin cobertura, se manda sola en cuanto vuelve.">
      <template #actions>
        <RouterLink :to="{ name: 'club-attendance', query: { partido: matchId } }" class="btn-ghost"><Icon icon="calendar-days" class="h-3.5 w-3.5" />Todos los partidos</RouterLink>
      </template>
    </PageHeader>
    <Alert v-if="!auth.isClub" kind="warning">Solo la cuenta del club lleva la taquilla de sus partidos.</Alert>
    <BoxOfficeBoard v-else :key="matchId" :target="{ kind: 'club', matchId }" />
  </div>
</template>
