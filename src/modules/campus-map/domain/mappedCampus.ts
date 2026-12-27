import type { CampusId } from '@root/modules/campus/domain/campus';

/** Os campi com mapa no app, na ordem da lista. */
export const MAPPED_CAMPUSES = ['maracana', 'sao-goncalo'] as const;
export type MappedCampus = (typeof MAPPED_CAMPUSES)[number];
/** Os que têm só as ruas e os prédios, sem andares nem trajeto. */
export type SmallCampus = Exclude<MappedCampus, 'maracana'>;

export const hasMap = (campus: CampusId | null): campus is MappedCampus =>
  MAPPED_CAMPUSES.includes(campus as MappedCampus);
