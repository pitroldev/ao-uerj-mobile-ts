import type {
  PartialRID,
  SubjectClassesSchedule,
  SubjectInfo,
} from '@root/modules/academics/domain/models';
import { groupSchedule } from '@root/modules/academics/presentation/classSchedule';
import type { Schedule } from '@root/modules/planning/domain/models';
import {
  hasScheduleConflict,
  scheduleIntervals,
} from '@root/modules/planning/domain/rules';

/** Os horários de outro pedido do aluno; `null` enquanto não se sabe. */
export type RequestedClass = { name: string; times: Schedule[] | null };

export type OtherClass = {
  classNumber: number;
  schedule: ReturnType<typeof groupSchedule>;
  /** Os pedidos do aluno que batem com esta turma. */
  clashes: string[];
  /** Os horários de tudo o que o aluno pediu são conhecidos. */
  checked: boolean;
  /** Lugares que sobram, já descontados os pedidos; `null` sem os números. */
  free: number | null;
  demand: { requested: number; available: number } | null;
};

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Os horários de uma turma; `null` com um tempo que o app não conhece. */
function timesOf({ schedule }: SubjectClassesSchedule): Schedule[] | null {
  if (!schedule?.length) return null;
  try {
    return scheduleIntervals(schedule);
  } catch {
    return null;
  }
}

/** Os horários da turma pedida, na página da disciplina. */
export function requestedTimes(
  details: SubjectInfo | undefined,
  { classNumber }: Pick<PartialRID, 'classNumber'>,
): Schedule[] | null {
  const own = details?.classes?.find(
    item => item.classNumber === Number(classNumber),
  );
  return own ? timesOf(own) : null;
}

/**
 * Na inscrição valem as vagas para solicitação e os pedidos delas; a turma já
 * pode ter gente confirmada, e aí vale o menor dos dois.
 */
function seatsLeft({ vacancies }: SubjectClassesSchedule): {
  free: OtherClass['free'];
  demand: OtherClass['demand'];
} {
  const { available, taken, requestedAvailable, requestedTaken } =
    vacancies?.uerj ?? {};
  const asked =
    isCount(requestedAvailable) &&
    requestedAvailable > 0 &&
    isCount(requestedTaken)
      ? { requested: requestedTaken, available: requestedAvailable }
      : null;
  const frees = [
    asked ? asked.available - asked.requested : null,
    isCount(available) && isCount(taken) ? available - taken : null,
  ].filter(value => value !== null);
  return {
    free: frees.length ? Math.max(0, Math.min(...frees)) : null,
    demand: asked,
  };
}

/**
 * As turmas da disciplina que o aluno não pediu (`own` são as que ele pediu):
 * primeiro as que cabem na grade dele, depois as que têm mais lugar.
 */
export function otherClasses(
  details: SubjectInfo,
  own: readonly Pick<PartialRID, 'classNumber'>[],
  requests: readonly RequestedClass[],
): OtherClass[] {
  const asked = new Set(own.map(item => Number(item.classNumber)));
  return (details.classes ?? [])
    .flatMap(item => {
      const { classNumber } = item;
      if (!isCount(classNumber) || asked.has(classNumber)) return [];
      const times = timesOf(item);
      const clashes = times
        ? requests
            .filter(
              request =>
                request.times && hasScheduleConflict(request.times, times),
            )
            .map(request => request.name)
        : [];
      return [
        {
          classNumber,
          schedule: groupSchedule(item.schedule),
          clashes,
          checked: times !== null && requests.every(request => request.times),
          ...seatsLeft(item),
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(a.clashes.length > 0) - Number(b.clashes.length > 0) ||
        (b.free ?? 0) - (a.free ?? 0) ||
        a.classNumber - b.classNumber,
    );
}
