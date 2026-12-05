<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { api } from '@/api';
import { useRoute, useRouter } from 'vue-router';
import { ApiError, errorMessage } from '@/api/http';
import AppFeaturesInfo from '@/components/auth/AppFeaturesInfo.vue';
import PasswordChecklist from '@/components/auth/PasswordChecklist.vue';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/utils/password';
import ClubPicker from '@/components/clubs/ClubPicker.vue';
import AuthPanel from '@/components/layout/AuthPanel.vue';
import Alert from '@/components/ui/Alert.vue';
import ChoiceToggle from '@/components/ui/ChoiceToggle.vue';
import type { ChoiceOption } from '@/components/ui/choice';
import { useAuthStore } from '@/stores/auth';
import type { AccountType, LicensingCatalogDto, Position, SquadInviteDto } from '@/types/api';
import { legalEntity } from '@/legal/entity';
import { formatPrice, positionLabels } from '@/utils/format';
import TeamName from '@/components/teams/TeamName.vue';
import PlayerName from '@/components/players/PlayerName.vue';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const form = reactive<{
  accountType: AccountType;
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  accessCode: string;
  /** Jugador o técnico sin club: sin código, con un mes de prueba de la licencia individual. */
  independent: boolean;
  position: Position | null;
}>({
  accountType: typeof route.query.invite === 'string' ? 'Player' : typeof route.query.beta === 'string' ? 'Club' : route.query.tipo === 'jugador' ? 'Player' : 'Coach',
  email: '',
  password: '',
  confirmPassword: '',
  displayName: '',
  accessCode: typeof route.query.invite === 'string' ? route.query.invite.toUpperCase() : typeof route.query.code === 'string' ? route.query.code.toUpperCase() : '',
  independent: typeof route.query.sinclub === 'string' && typeof route.query.invite !== 'string' && typeof route.query.code !== 'string',
  position: null,
});

// Con código de un club o por su cuenta (solo jugadores y cuerpo técnico).
type Mode = 'club' | 'own';
const modeOptions: ChoiceOption<Mode>[] = [
  { value: 'club', label: 'Con código de mi club' },
  { value: 'own', label: 'Sin club, por mi cuenta' },
];
const positionChoices: ChoiceOption<Position>[] = (Object.keys(positionLabels) as Position[]).map((value) => ({ value, label: positionLabels[value] }));
// Precios de la licencia individual (los fija la administración): se dicen antes de crear la cuenta.
const catalog = shallowRef<LicensingCatalogDto | null>(null);

// Beta cerrada: el alta de un club exige la invitación del administrador (enlace /registro?beta=CODIGO).
const clubInvite = ref(typeof route.query.beta === 'string' ? route.query.beta.toUpperCase() : '');
const clubInviteRequired = ref(false);
onMounted(async () => {
  try {
    clubInviteRequired.value = (await api.auth.registrationOptions()).clubInviteRequired;
  } catch {
    /* sin respuesta: el servidor lo exigirá igualmente si hace falta */
  }
  try {
    catalog.value = await api.licensing.plans();
  } catch {
    /* sin precios: el texto los omite */
  }
});

// La invitación es para un club concreto: en cuanto el código vale, ese club queda elegido y no se puede cambiar.
const invitedClub = ref<string | null>(null);
const inviteInvalid = ref(false);
let inviteLookup = 0;
// Los códigos se comprueban cuando se deja de teclear, no con cada tecla.
const typingPause = () => new Promise((resolve) => setTimeout(resolve, 300));
watch(clubInvite, async (value) => {
  const code = value.trim();
  const lookup = ++inviteLookup;
  inviteInvalid.value = false;
  if (invitedClub.value && form.displayName === invitedClub.value) form.displayName = '';
  invitedClub.value = null;
  if (code.length < 10) return;
  await typingPause();
  if (lookup !== inviteLookup) return;
  try {
    const result = await api.auth.clubInvitation(code);
    if (lookup !== inviteLookup) return;
    invitedClub.value = result.clubName;
    if (result.clubName) form.displayName = result.clubName;
  } catch {
    if (lookup === inviteLookup) inviteInvalid.value = true;
  }
}, { immediate: true });

// Aceptación expresa de las condiciones y la política de privacidad: sin ella no se envía el formulario.
const acceptsTerms = ref(false);

const isPlayer = computed(() => form.accountType === 'Player');
const isCoach = computed(() => form.accountType === 'Coach');
const isClub = computed(() => form.accountType === 'Club');
const independent = computed(() => !isClub.value && form.independent);
const mode = computed<Mode>({
  get: () => (form.independent ? 'own' : 'club'),
  set: (value) => { form.independent = value === 'own'; },
});
// «4,90 €/mes o 49 €/año» de la licencia de este tipo de cuenta.
const individualPrice = computed(() => {
  const c = catalog.value;
  if (!c) return null;
  const price = isPlayer.value ? c.individualPlayer : c.individualCoach;
  return `${formatPrice(price.monthlyPriceCents, c.currency)}/mes o ${formatPrice(price.yearlyPriceCents, c.currency)}/año`;
});

const accountTypes: { value: AccountType; title: string; description: string }[] = [
  { value: 'Coach', title: 'Cuerpo técnico', description: 'Entrenador, ayudante, delegado… Con el código de acceso de tu club registras las actas de tu plantilla; sin club, trabajas por tu cuenta.' },
  { value: 'Player', title: 'Jugador', description: 'Con el código personal que te da tu club entras ya con tu ficha; sin club, sigues equipos y jugadores por tu cuenta.' },
  { value: 'Club', title: 'Club', description: 'Das de alta a los técnicos de tus equipos cada temporada con un código de acceso.' },
];

// La contraseña se escribe dos veces y tienen que coincidir (también lo comprueba el servidor).
const passwordMismatch = computed(() => form.confirmPassword.length > 0 && form.confirmPassword !== form.password);
const passwordsMatch = computed(() => form.password.length > 0 && form.confirmPassword === form.password);

const loading = ref(false);
const error = ref<string | null>(null);
const fieldErrors = ref<Record<string, string[]>>({});

// El jugador no escribe su nombre: el código personal identifica su ficha y la cuenta se llama como ella.
const invite = shallowRef<SquadInviteDto | null>(null);
const inviteError = ref<string | null>(null);
const checkingInvite = ref(false);
const inviteCode = computed(() => form.accessCode.trim());

watch(
  () => [form.accountType, inviteCode.value, form.independent] as const,
  async ([type, code, own]) => {
    invite.value = null;
    inviteError.value = null;
    if (type !== 'Player' || own || code.length < 12) return;
    await typingPause();
    if (inviteCode.value !== code || form.accountType !== 'Player') return;
    checkingInvite.value = true;
    try {
      const result = await api.auth.invite(code);
      if (inviteCode.value !== code) return;
      invite.value = result;
    } catch (e) {
      if (inviteCode.value === code) inviteError.value = errorMessage(e);
    } finally {
      if (inviteCode.value === code) checkingInvite.value = false;
    }
  },
  { immediate: true },
);

async function submit() {
  loading.value = true;
  error.value = null;
  fieldErrors.value = {};
  try {
    await auth.register({
      email: form.email,
      password: form.password,
      confirmPassword: form.confirmPassword,
      displayName: isPlayer.value && !independent.value ? null : form.displayName,
      accountType: form.accountType,
      position: isPlayer.value && independent.value ? form.position : null,
      birthDate: null,
      accessCode: independent.value ? null : isPlayer.value || isCoach.value ? inviteCode.value : isClub.value && clubInvite.value.trim() ? clubInvite.value.trim() : null,
      independent: independent.value,
    });
    await router.push({ name: 'home' });
  } catch (e) {
    error.value = errorMessage(e);
    if (e instanceof ApiError) fieldErrors.value = e.fieldErrors;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthPanel narrow title="Todo tu club, en un solo sitio" subtitle="Para clubes, cuerpos técnicos y jugadores.">
    <div>
      <!-- En el móvil «Qué incluye» va debajo: al lado partiría el título. -->
      <div class="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div class="min-w-0">
          <h1 class="text-3xl font-bold text-slate-900">Darme de alta</h1>
          <p class="mt-1 text-sm text-slate-500">Elige qué papel tienes: la cuenta no se puede cambiar después.</p>
        </div>
        <AppFeaturesInfo class="sm:mt-1.5" />
      </div>

      <form class="mt-6 space-y-4" @submit.prevent="submit">
        <Alert v-if="error" kind="error">{{ error }}</Alert>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tipo de cuenta">
          <button
            v-for="type in accountTypes"
            :key="type.value"
            type="button"
            role="radio"
            :aria-checked="form.accountType === type.value"
            class="rounded-xl border p-3 text-left transition"
            :class="form.accountType === type.value ? 'border-brand-400 bg-brand-500/15 ring-2 ring-brand-500/30' : 'border-slate-200 bg-surface hover:border-brand-400/60'"
            @click="form.accountType = type.value"
          >
            <p class="font-medium text-slate-900">{{ type.title }}</p>
            <!-- Sobre el azul de la elegida, slate-500 no llega a 4,5:1 en el tema claro. -->
            <p class="mt-1 text-xs" :class="form.accountType === type.value ? 'text-slate-600' : 'text-slate-500'">{{ type.description }}</p>
          </button>
        </div>

        <div v-if="!isClub" class="space-y-2">
          <ChoiceToggle v-model="mode" :options="modeOptions" label="Con club o sin club" min-item="11rem" />
          <p v-if="independent" class="rounded-xl border border-line bg-surface-2 p-3 text-xs leading-relaxed text-slate-600">
            <template v-if="isCoach">
              Trabajas por tu cuenta: tu agenda de sesiones, tu biblioteca de ejercicios, el seguimiento de equipos y jugadores
              y la previa de cualquier partido. Nunca ves lo interno de ningún club.
            </template>
            <template v-else>
              Sigues equipos y jugadores, ves sus próximos partidos y sus números oficiales y apuntas notas que solo ves tú. Sin
              ficha hasta entrar en un club: tus números llegan cuando te dé el código de tu ficha.
            </template>
            Un mes gratis, sin tarjeta; después, la {{ isCoach ? 'licencia de entrenador' : 'licencia de jugador' }}{{ individualPrice ? ` (${individualPrice})` : '' }}.
            Pedir y canjear pases es igual que con cualquier cuenta.
          </p>
        </div>

        <div v-if="isCoach && !independent">
          <label class="label" for="accessCode">Código de acceso de tu club</label>
          <input
            id="accessCode"
            v-model="form.accessCode"
            type="text"
            required
            maxlength="12"
            autocomplete="off"
            spellcheck="false"
            placeholder="ABCD234567"
            class="input font-mono uppercase tracking-widest"
            @input="form.accessCode = form.accessCode.toUpperCase()"
          />
          <p class="mt-1 text-xs text-slate-400">
            Te lo entrega tu club al nombrarte para un equipo y una temporada. Al crear la cuenta quedas en el cuerpo técnico de esa plantilla.
          </p>
          <p v-if="fieldErrors.accessCode" class="field-error">{{ fieldErrors.accessCode[0] }}</p>
        </div>

        <div v-if="isPlayer && independent" class="space-y-4">
          <div>
            <label class="label" for="displayName">Nombre y apellidos</label>
            <input id="displayName" v-model="form.displayName" type="text" required maxlength="100" autocomplete="name" class="input" />
            <p v-if="fieldErrors.displayName" class="field-error">{{ fieldErrors.displayName[0] }}</p>
          </div>
          <div>
            <p class="label">Posición</p>
            <ChoiceToggle v-model="form.position" :options="positionChoices" label="Posición" min-item="7.5rem" />
            <p v-if="fieldErrors.position" class="field-error">{{ fieldErrors.position[0] }}</p>
          </div>
        </div>

        <div v-if="isPlayer && !independent">
          <label class="label" for="inviteCode">Tu código personal de invitación</label>
          <input
            id="inviteCode"
            v-model="form.accessCode"
            type="text"
            required
            maxlength="20"
            autocomplete="off"
            spellcheck="false"
            placeholder="ABCD2345EFGH"
            class="input font-mono uppercase tracking-widest"
            @input="form.accessCode = form.accessCode.toUpperCase()"
          />
          <p v-if="fieldErrors.accessCode" class="field-error">{{ fieldErrors.accessCode[0] }}</p>
          <p v-else-if="inviteError" class="field-error">{{ inviteError }}</p>
          <p v-else-if="checkingInvite" class="mt-1 flex items-center gap-2 text-xs text-slate-400"><span class="busy-spinner"></span>Comprobando el código…</p>
          <p v-else-if="!invite" class="mt-1 text-xs text-slate-400">
            Te lo genera tu club o tu entrenador para tu ficha. No tienes que escribir tu nombre: la cuenta se crea con el de la ficha.
          </p>
          <div v-if="invite" class="mt-3 rounded-xl border border-accent-400/40 bg-brand-500/10 p-4">
            <p class="text-xs font-semibold uppercase tracking-wide text-own">Tu ficha de jugador</p>
            <p class="mt-1 text-lg font-semibold text-slate-900"><PlayerName :name="invite.player.fullName" :photo-url="invite.player.photoUrl" size="sm" /></p>
            <p class="mt-1 text-sm text-slate-500">
              <TeamName :name="invite.teamName" :crest-url="invite.teamCrestUrl" :team-id="invite.teamId" /> · {{ invite.competitionName }} · {{ invite.seasonLabel }}
              <template v-if="invite.player.position"> · {{ positionLabels[invite.player.position] }}</template>
            </p>
            <p class="mt-2 text-xs text-slate-500">Si esta no es tu ficha, no sigas: avisa a quien te dio el código.</p>
          </div>
        </div>

        <div v-if="isClub && (clubInviteRequired || clubInvite)">
          <label class="label" for="clubInvite">Invitación a la beta</label>
          <input
            id="clubInvite"
            v-model="clubInvite"
            type="text"
            :required="clubInviteRequired"
            maxlength="20"
            autocomplete="off"
            spellcheck="false"
            placeholder="ABCDE23456"
            class="input font-mono uppercase tracking-widest"
            @input="clubInvite = clubInvite.toUpperCase()"
          />
          <p class="mt-1 text-xs text-slate-400">
            Atilen está en beta cerrada: los clubes entran con una invitación. Si quieres una, escríbenos a {{ legalEntity.email }}.
          </p>
          <p v-if="fieldErrors.accessCode" class="field-error">{{ fieldErrors.accessCode[0] }}</p>
          <p v-else-if="inviteInvalid" class="field-error">La invitación no existe, ha caducado o ya se ha usado.</p>
        </div>

        <div v-if="isClub">
          <label class="label" for="displayName">Club</label>
          <ClubPicker id="displayName" v-model="form.displayName" :locked="!!invitedClub" />
          <p v-if="invitedClub" class="mt-1 text-xs text-slate-400">
            Tu invitación es para {{ invitedClub }}: el club va fijado y no se puede cambiar.
          </p>
          <p v-else class="mt-1 text-xs text-slate-400">
            Elige tu club de la lista: solo puede haber una cuenta por club y al crearla quedan vinculados todos sus equipos (primero y filiales).
          </p>
          <p v-if="fieldErrors.displayName" class="field-error">{{ fieldErrors.displayName[0] }}</p>
        </div>
        <div v-else-if="isCoach">
          <label class="label" for="displayName">Nombre y apellidos</label>
          <input id="displayName" v-model="form.displayName" type="text" required maxlength="120" class="input" />
          <p v-if="fieldErrors.displayName" class="field-error">{{ fieldErrors.displayName[0] }}</p>
        </div>

        <div>
          <label class="label" for="email">Email</label>
          <input id="email" v-model="form.email" type="email" autocomplete="email" required class="input" />
          <p v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email[0] }}</p>
        </div>

        <div>
          <label class="label" for="password">Contraseña</label>
          <input id="password" v-model="form.password" type="password" autocomplete="new-password" required :minlength="PASSWORD_MIN_LENGTH" :maxlength="PASSWORD_MAX_LENGTH" class="input" aria-describedby="password-rules" />
          <PasswordChecklist id="password-rules" :password="form.password" :email="form.email" />
          <p v-for="message in fieldErrors.password ?? []" :key="message" class="field-error">{{ message }}</p>
        </div>

        <div>
          <label class="label" for="confirm-password">Repite la contraseña</label>
          <input id="confirm-password" v-model="form.confirmPassword" type="password" autocomplete="new-password" required :maxlength="PASSWORD_MAX_LENGTH" class="input" />
          <p v-if="passwordMismatch" class="field-error">No coincide con la contraseña.</p>
          <p v-for="message in fieldErrors.confirmPassword ?? []" :key="message" class="field-error">{{ message }}</p>
        </div>

        <label class="flex items-start gap-3 text-sm text-slate-600">
          <input v-model="acceptsTerms" type="checkbox" required class="mt-1 h-4 w-4 shrink-0 accent-brand-500" />
          <span>
            He leído y acepto las
            <RouterLink to="/condiciones" target="_blank" class="font-semibold text-accent-400 hover:underline">condiciones de uso</RouterLink>
            y la
            <RouterLink to="/privacidad" target="_blank" class="font-semibold text-accent-400 hover:underline">política de privacidad</RouterLink>.
            Confirmas que eres mayor de edad{{ isClub ? ' y que puedes actuar en nombre del club' : '' }}.
          </span>
        </label>

        <button type="submit" class="btn-primary w-full" v-busy="loading" :disabled="loading || !acceptsTerms || !passwordsMatch || (isClub && !form.displayName) || (isClub && clubInviteRequired && !clubInvite.trim()) || (isPlayer && !independent && !invite) || (isPlayer && independent && (!form.displayName.trim() || !form.position))">
          {{ loading ? 'Creando cuenta…' : independent ? 'Crear mi cuenta sin club' : isPlayer ? 'Crear mi cuenta y vincular mi ficha' : isClub ? 'Crear cuenta de club' : 'Crear cuenta y canjear el código' }}
        </button>
      </form>

      <p class="mt-4 text-center text-sm text-slate-500">
        ¿Ya tienes cuenta?
        <RouterLink to="/login" class="font-semibold text-accent-400 hover:underline">Entra</RouterLink>
      </p>
    </div>
  </AuthPanel>
</template>
