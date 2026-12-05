<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import Alert from '@/components/ui/Alert.vue';
import { confirmDialog } from '@/composables/useConfirm';
import type { ClubLicenseDto, LicensingCatalogDto } from '@/types/api';
import { billingIntervalSuffix, formatDate, formatPrice, formatStorage, storagePacksLabel } from '@/utils/format';
import StaffSeatsStepper from './StaffSeatsStepper.vue';
import { addOnProration, isSubscribed, priceOf, storagePacksNeeded, subscriptionPrice } from './plans';

/**
 * Ampliar o reducir el espacio de vídeo del club, con la licencia de club contratada y renovándose. Las ampliaciones que
 * se añaden valen ya y se cobra la parte que queda del periodo (en la prueba, nada); las que se quitan bajan el espacio
 * ya y se dejan de pagar en la renovación. Nunca por debajo de lo que ocupan los vídeos (la API lo vuelve a comprobar).
 */
const props = withDefaults(defineProps<{ license: ClubLicenseDto; catalog: LicensingCatalogDto; plansLink?: boolean }>(), { plansLink: true });
const emit = defineEmits<{ changed: [license: ClubLicenseDto, notice: string] }>();

const storage = computed(() => props.license.storage);
const target = computed(() => storage.value.nextPacks ?? storage.value.packs);
const packs = ref(0);
watch(target, (value) => { packs.value = value; }, { immediate: true });

const subscribed = computed(() => isSubscribed(props.license));
const resumable = computed(() => props.license.contracted && !props.license.autoRenew && props.license.status !== 'Expired');
const min = computed(() => Math.min(storagePacksNeeded(storage.value), props.catalog.maxStoragePacks));
const renewalInterval = computed(() => props.license.nextInterval ?? props.license.interval ?? 'Monthly');
const inTrial = computed(() => props.license.status === 'Trial' || !props.license.paidUntil);
const money = (cents: number) => formatPrice(cents, props.catalog.currency);
const gb = (count: number) => `${storage.value.includedGb + count * storage.value.packGb} GB`;
const packPrice = computed(() => `${money(priceOf(props.catalog.storagePack, renewalInterval.value))}${billingIntervalSuffix[renewalInterval.value]}`);
// Ampliar sube de las que hay; reducir baja de las de la renovación; entre medias, solo cambia una reducción ya pedida.
const action = computed(() => (packs.value > storage.value.packs ? 'Ampliar' : packs.value < target.value ? 'Reducir' : 'Cambiar'));

const busy = ref(false);
const error = ref<string | null>(null);

async function save() {
  const l = props.license;
  const s = storage.value;
  if (packs.value === target.value) return;
  const added = packs.value - s.packs;
  const renewal = l.renewsOn ? formatDate(l.renewsOn) : '';
  const nextCents = subscriptionPrice(props.catalog, renewalInterval.value, l.nextStaffSeats ?? l.staffSeats, packs.value);
  const next = `${money(nextCents)}${billingIntervalSuffix[renewalInterval.value]}`;
  let message: string;
  if (added > 0 && !inTrial.value) {
    const now = addOnProration(l, added, priceOf(props.catalog.storagePack, l.interval!));
    message = `El espacio pasa a ${gb(packs.value)} desde ya (${storagePacksLabel(added)} más). Hoy se cobran unos ${money(now)}, la parte de lo que queda hasta el ${renewal}; desde la renovación pagarás ${next}.`;
  } else if (added > 0) {
    message = `El espacio pasa a ${gb(packs.value)} desde ya, sin cobro hasta que acabe la prueba: el primer cobro, el ${renewal}, será de ${next}.`;
  } else if (packs.value === s.packs) {
    message = `Anulas la reducción que habías pedido: mantienes ${gb(packs.value)} y en la renovación del ${renewal} pagarás ${next}.`;
  } else if (inTrial.value) {
    message = `El espacio se queda en ${gb(packs.value)} desde ya. El primer cobro, el ${renewal}, será de ${next}.`;
  } else {
    message = `El espacio se queda en ${gb(packs.value)} desde ya y lo que quitas se deja de pagar en la renovación del ${renewal}: desde entonces pagarás ${next}.`;
  }
  const title = action.value === 'Ampliar' ? 'Ampliar el espacio de vídeo' : action.value === 'Reducir' ? 'Reducir el espacio de vídeo' : 'Cambiar el espacio de la renovación';
  if (!(await confirmDialog({ title, message, confirmLabel: action.value }))) return;

  busy.value = true;
  error.value = null;
  try {
    const updated = await api.licensing.changeStoragePacks(packs.value);
    const reduced = updated.storage.nextPacks !== null ? ' Lo que has quitado se deja de pagar en la renovación.' : '';
    emit('changed', updated, `Listo: el espacio de vídeo de ${updated.clubName} es de ${formatStorage(updated.storage.limitBytes)}.${reduced}`);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <template v-if="subscribed">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-semibold text-slate-900">
            {{ gb(packs) }}<span class="font-normal text-slate-500"> · {{ storage.includedGb }} GB incluidos<template v-if="packs > 0"> + {{ storagePacksLabel(packs) }}</template></span>
          </p>
          <p class="text-xs text-slate-500">Cada ampliación suma {{ storage.packGb }} GB por {{ packPrice }}.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <StaffSeatsStepper
            v-model="packs"
            :min="min"
            :max="catalog.maxStoragePacks"
            :disabled="busy"
            label="Ampliaciones de espacio"
            minus-label="Quitar una ampliación"
            plus-label="Añadir una ampliación"
          />
          <button type="button" class="btn-primary" v-busy="busy" :disabled="busy || packs === target" @click="save">
            {{ packs === target ? 'Guardar' : action }}
          </button>
        </div>
      </div>
      <p v-if="storage.nextPacks !== null" class="mt-2 text-xs text-slate-500">
        <Icon icon="calendar-check" class="mr-1 h-3 w-3" />Pagas {{ storagePacksLabel(storage.packs) }} hasta la renovación; desde entonces, {{ storage.nextPacks }}.
      </p>
      <p v-if="min > 0" class="mt-2 text-xs text-slate-500">
        <Icon icon="lock" class="mr-1 h-3 w-3" />Los vídeos del club ocupan {{ formatStorage(storage.usedBytes) }}: necesitáis al menos
        {{ gb(min) }} ({{ storagePacksLabel(min) }}) y no se puede bajar de ahí. Para reducirlo más, el cuerpo técnico de cada equipo tiene
        que borrar antes desde el partido los vídeos que ya no necesitéis.
      </p>
    </template>
    <p v-else-if="license.status === 'Expired'" class="text-sm text-slate-500">
      Con la licencia caducada no se puede ampliar el espacio: renuévala primero. Los vídeos se conservan.
    </p>
    <p v-else-if="resumable" class="text-sm text-slate-500">
      Con la renovación cancelada no se puede cambiar el espacio: tienes {{ formatStorage(storage.limitBytes) }} hasta el {{ formatDate(license.validUntil) }}.
    </p>
    <p v-else class="text-sm text-slate-500">
      La prueba incluye {{ storage.includedGb }} GB. Para ampliarlo, primero
      <RouterLink v-if="plansLink" :to="{ name: 'licenses' }" class="font-medium text-accent-400 hover:underline">contrata la licencia de club</RouterLink>
      <template v-else>contrata la licencia de club</template>: si lo haces durante la prueba, no se cobra nada hasta que acabe.
    </p>
    <Alert v-if="error" kind="error" class="mt-3">{{ error }}</Alert>
  </div>
</template>
