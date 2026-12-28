import { useMemo } from 'react';

import type { NoticeProps } from '@components/ui';
import { isCanceled } from '@features/AttendedClassesSchedule/scheduleFormat';
import {
  isPortalBlocked,
  useCurriculum,
  useHistory,
  useSchedule,
  useUniversalSubjects,
} from '@root/modules/academics/presentation/queries';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  knownSubjects,
  type KnownSubject,
} from '@root/modules/academics/domain/rules/subjectSearch';

const NOTHING: KnownSubject[] = [];

/** O que falta da lista: sem isso, a busca diria que a disciplina não existe. */
export type MissingLists = {
  /** Ainda chegando. */
  loading: boolean;
  /** O aviso do que não chegou; `null` com tudo aqui. */
  problem: Pick<NoticeProps, 'kind' | 'tone' | 'text'> | null;
  retry: () => void;
};

type Source = ReturnType<typeof useCurriculum | typeof useUniversalSubjects>;

const failed = ({ data, isFetching }: Source) =>
  data === undefined && !isFetching;

function problemOf(
  curriculum: Source,
  universal: Source,
): MissingLists['problem'] {
  const sources = [curriculum, universal].filter(failed);
  if (!sources.length) return null;
  if (sources.some(({ error }) => isPortalBlocked(error)))
    return { kind: 'blocked' };
  const what =
    sources.length > 1
      ? 'A lista de disciplinas não carregou.'
      : sources[0] === curriculum
        ? 'As disciplinas do seu curso não carregaram.'
        : 'As universais não carregaram.';
  return sources.some(({ isPaused }) => isPaused)
    ? { kind: 'offline', text: `Sem conexão. ${what}` }
    : { tone: 'warn', text: what };
}

/**
 * As disciplinas do curso, as universais e as do histórico, com a situação do
 * aluno em cada uma. As universais são uma lista grande: só são lidas quando
 * ele começa a procurar.
 */
export function useKnownSubjects(searching: boolean): {
  subjects: KnownSubject[];
  missing: MissingLists;
  /** As da grade deste período, por `subjectKey`. */
  taking: ReadonlySet<string>;
} {
  const curriculum = useCurriculum();
  const history = useHistory();
  const schedule = useSchedule();
  const universal = useUniversalSubjects(searching);

  const taking = useMemo(
    () =>
      new Set(
        schedule.data
          ?.filter(item => !isCanceled(item))
          .map(item => subjectKey(item.class?.id ?? item.subject_id)),
      ),
    [schedule.data],
  );
  const subjects = useMemo(
    () =>
      searching
        ? knownSubjects({
            curriculum: curriculum.data,
            universal: universal.data,
            history: history.data,
            schedule: [...taking],
          })
        : NOTHING,
    [searching, curriculum.data, universal.data, history.data, taking],
  );

  return {
    subjects,
    taking,
    missing: {
      loading: [curriculum, universal].some(
        ({ data, isFetching }) => data === undefined && isFetching,
      ),
      problem: problemOf(curriculum, universal),
      retry: () => {
        for (const source of [curriculum, universal])
          if (failed(source)) void source.refetch();
      },
    },
  };
}
