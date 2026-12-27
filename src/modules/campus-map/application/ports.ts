import type { SmallCampus } from '../domain/mappedCampus';
import type { CampusAtlas, SmallCampusAtlas } from '../domain/types';

export interface CampusMapRepository {
  /** O Maracanã: o pavilhão, os andares e o trajeto. */
  read(): CampusAtlas;
  /** Os outros: só as ruas, os prédios e os lugares. */
  readSmall(campus: SmallCampus): SmallCampusAtlas;
}
