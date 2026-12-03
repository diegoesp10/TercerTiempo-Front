import type { ChoiceOption } from '@/components/ui/choice';
import type { MatchDto } from '@/types/api';
import type { OwnMatchDto, OwnMatchKind } from '@/types/attendance';

// Partidos propios del club en la taquilla: los que no trae la liga (amistosos, copa, torneos...).
export const OWN_MATCH_KINDS: readonly ChoiceOption<OwnMatchKind>[] = [
  { value: 'Friendly', label: 'Amistoso' },
  { value: 'Cup', label: 'Copa' },
  { value: 'Tournament', label: 'Torneo' },
  { value: 'Other', label: 'Otro' },
];

export const ownKindLabel = (kind: OwnMatchKind) => OWN_MATCH_KINDS.find((k) => k.value === kind)?.label ?? 'Otro';

// Sin rival (un torneo, una fiesta), el partido va por su nombre; con rival, como cualquier otro: «Local - Visitante».
export const hasNoRival = (own: OwnMatchDto | null | undefined) => !!own && !own.opponent;

export const fixtureName = (match: MatchDto, own: OwnMatchDto | null | undefined) =>
  hasNoRival(own) ? (own?.title ?? match.awayTeam.name) : `${match.homeTeam.name} - ${match.awayTeam.name}`;

// «Amistoso», «Copa · Copa Federación, octavos» (el nombre, si no es ya lo que se ve como partido).
export const ownCaption = (own: OwnMatchDto) =>
  own.title && own.opponent ? `${ownKindLabel(own.kind)} · ${own.title}` : ownKindLabel(own.kind);
