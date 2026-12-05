/** Un equipo de un calendario que junta varios (la agenda del club o la del técnico con más de una plantilla). */
export interface MarkableTeam {
  teamId: string;
  name: string;
  shortName: string;
  crestUrl: string | null;
}

// La letra del filial al final del nombre: «Caudal Deportivo 'B'», «CD Mosconia B».
const FILIAL_SUFFIX = /[‘'"«]\s*([\p{L}\d]{1,3})\s*[’'"»]\s*$|\s([B-Z])$/u;
export const filialSuffix = (name: string) => {
  const match = FILIAL_SUFFIX.exec(name.trim());
  return match ? (match[1] ?? match[2])! : null;
};

/**
 * Lo que distingue a cada equipo junto a su escudo cuando el calendario junta varios. El primer equipo y su filial suelen
 * compartir abreviatura y escudo: el primero va solo con el escudo y el filial, con su letra al lado («B»). Si ni así se
 * distinguen (dos sin letra de filial, o dos con la misma), con su nombre. Un equipo que no comparte abreviatura con
 * ningún otro, solo el escudo (null).
 */
export function teamMarks(teams: MarkableTeam[]): Map<string, string | null> {
  const groups = new Map<string, MarkableTeam[]>();
  for (const team of teams) {
    const key = (team.shortName || team.name).trim().toLocaleUpperCase('es');
    const group = groups.get(key) ?? [];
    if (!group.some((t) => t.teamId === team.teamId)) group.push(team);
    groups.set(key, group);
  }

  const marks = new Map<string, string | null>();
  for (const group of groups.values()) {
    const proposed = group.map((t) => (group.length > 1 ? filialSuffix(t.name) : null));
    group.forEach((team, i) => {
      const clash = group.length > 1 && proposed.filter((m) => m === proposed[i]).length > 1;
      marks.set(team.teamId, clash ? team.name : proposed[i]!);
    });
  }
  return marks;
}

/** El escudo del club: el de su primer equipo (el que no es filial) o, si no lo tiene, el de cualquiera de sus equipos. */
export const clubCrest = (teams: MarkableTeam[]) =>
  teams.find((t) => t.crestUrl && !filialSuffix(t.name))?.crestUrl ?? teams.find((t) => t.crestUrl)?.crestUrl ?? null;
