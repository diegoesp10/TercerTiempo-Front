<script setup lang="ts">
import { computed } from 'vue';
import { useAuthStore } from '@/stores/auth';
import type { IndividualLicenseDto } from '@/types/api';
import { formatDate, formatPrice, individualLicenseLabels } from '@/utils/format';

/**
 * Lo que ve quien abre una herramienta propia sin licencia que le cubra: qué le falta y dónde contratarla. Lo guardado
 * se conserva, y los pases y lo de cualquier cuenta siguen igual.
 */
const props = defineProps<{ individual: IndividualLicenseDto | null; what: string }>();
const auth = useAuthStore();

const label = computed(() => individualLicenseLabels[auth.isCoach ? 'Coach' : 'Player'].toLowerCase());
const price = computed(() =>
  props.individual
    ? `${formatPrice(props.individual.price.monthlyPriceCents)}/mes o ${formatPrice(props.individual.price.yearlyPriceCents)}/año`
    : null,
);
const expired = computed(() => props.individual?.status === 'Expired');
</script>

<template>
  <div class="card text-center">
    <span class="mx-auto grid h-12 w-12 place-items-center rounded-full bg-warning-soft text-warning"><Icon icon="lock" class="h-5 w-5" /></span>
    <h2 class="mt-3 text-lg font-semibold text-slate-900">{{ what }} necesita tu licencia</h2>
    <p class="mx-auto mt-2 max-w-md text-sm text-slate-600">
      <template v-if="expired && individual">
        Tu {{ label }} caducó el {{ formatDate(individual.validUntil) }}. Lo que tenías se conserva: vuelve en cuanto la renueves.
      </template>
      <template v-else>
        Te cubre la licencia de tu club mientras estés en un equipo con licencia; sin club, tu {{ label }}{{ price ? ` (${price})` : '' }}.
      </template>
      Pedir y canjear pases sigue igual.
    </p>
    <RouterLink :to="{ name: 'licenses' }" class="btn-primary mt-4">{{ expired ? 'Renovar mi licencia' : 'Ver mi licencia' }}</RouterLink>
  </div>
</template>
