import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { parseClassLocations } from '@root/modules/campus-map/domain/parseLocation';
import { campusOfSubject, type CampusId } from './campus';

/**
 * As aulas da grade dadas (ou que podem ser dadas) num campus. As virtuais
 * ficam de fora: sem sala informada e com a sala do AVA. No Maracanã, os
 * prédios fora do mapa (Fonseca Teles) também não contam, e uma sala que o
 * app não entende só conta para quem é de lá: quem confirmou outro campus
 * precisa de uma sala reconhecida para o app dizer que está no Maracanã.
 */
export function classesAt(
  schedule: readonly AttendedClassesSchedule[],
  place: CampusId,
  home: CampusId | null = null,
): AttendedClassesSchedule[] {
  const local = home === null || home === place;
  return schedule.filter(({ class: lesson }) => {
    const parts = parseClassLocations(lesson?.uerjLocation, lesson?.id)
      .map(({ result }) => result)
      .filter(({ kind }) => kind !== 'empty');
    if (!parts.length)
      return (
        local && !lesson?.avaLocation && campusOfSubject(lesson?.id) === place
      );
    return parts.some(part => {
      if (part.kind === 'virtual') return false;
      if (part.kind === 'elsewhere')
        return place !== 'maracana' && part.campus === place;
      return (
        place === 'maracana' &&
        (local || part.kind === 'room' || part.kind === 'place')
      );
    });
  });
}

/**
 * A grade que vale para o que só existe no Maracanã, como a Companhia: a de
 * quem é de lá (ou ainda não disse), inteira; a dos outros, só as aulas lá.
 */
export const maracanaClasses = (
  schedule: readonly AttendedClassesSchedule[],
  home: CampusId | null,
): readonly AttendedClassesSchedule[] =>
  home === null || home === 'maracana'
    ? schedule
    : classesAt(schedule, 'maracana', home);

/** Os códigos das disciplinas da grade, para o palpite do campus. */
export const subjectCodes = (
  schedule: readonly AttendedClassesSchedule[],
): string[] => schedule.map(item => item.class?.id ?? item.subject_id);
