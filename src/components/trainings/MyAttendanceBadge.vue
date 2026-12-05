<script setup lang="ts">
import { computed } from 'vue';
import Badge from '@/components/ui/Badge.vue';
import type { AttendanceStatus } from '@/types/api';
import { attendanceStatusTone, myAttendanceIcons, myAttendanceLabels } from '@/utils/format';

/**
 * La asistencia del jugador que mira, dicha a él: «Asistencia realizada» con su check, «Falta avisada»… Si antes de la
 * sesión ha contestado él mismo que va (`confirmed`), «Asistencia confirmada» en vez de «pendiente».
 */
const props = defineProps<{ status: AttendanceStatus; confirmed?: boolean }>();

const isConfirmed = computed(() => props.confirmed && props.status === 'Expected');
</script>

<template>
  <Badge v-if="isConfirmed" tone="green"><Icon icon="user-check" class="mr-1 h-3 w-3" />Asistencia confirmada</Badge>
  <Badge v-else :tone="attendanceStatusTone[status]"><Icon :icon="myAttendanceIcons[status]" class="mr-1 h-3 w-3" />{{ myAttendanceLabels[status] }}</Badge>
</template>
