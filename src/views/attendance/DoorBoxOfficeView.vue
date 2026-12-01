<script setup lang="ts">
import BoxOfficeBoard from '@/components/attendance/BoxOfficeBoard.vue';
import PageHeader from '@/components/ui/PageHeader.vue';

// El enlace de la puerta: quien cobra lo abre en su móvil sin cuenta y solo ve la taquilla de ese partido.
defineProps<{ token: string }>();
</script>

<template>
  <div class="mx-auto max-w-medium">
    <PageHeader title="Taquilla" subtitle="Un toque por cada persona que entra." />
    <BoxOfficeBoard :key="token" :target="{ kind: 'door', token }" />
  </div>
</template>
