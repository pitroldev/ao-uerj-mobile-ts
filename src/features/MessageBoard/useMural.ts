import { useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import type { AttendedSubjectInfo } from '@root/modules/academics/domain/models';
import { MURAL_READS_KEY } from '@root/modules/community/application/MuralReadRecords';
import type {
  Message,
  MessageThread,
} from '@root/modules/community/domain/models';
import {
  isAfter,
  newestMessage,
  readUntil,
  threadKey,
  type MuralReads,
} from '@root/modules/community/domain/threads';
import { communityKeys } from '@root/modules/community/presentation/queryKeys';
import { isTransientError } from '@root/shared/errors/AppError';

import { defaultMessagePeriod } from './messagePeriod';
import { threadOf } from './muralSubjects';
import { useToday } from './useToday';

/** A conversa de uma turma, como a lista do mural a mostra. */
export type Conversation = {
  subject: AttendedSubjectInfo;
  /** `null`: a turma ainda não escreveu. */
  last: Message | null;
  unread: number;
};

/** Até onde o aluno leu cada conversa e a ação de marcar o que ele viu. */
export function useMuralReads() {
  const { muralReads, identity } = useAppServices();
  const { account } = useIdentity();
  const queryClient = useQueryClient();
  const scope = account?.scope;
  const queryKey = useMemo(
    () => ['preferences', scope ?? 'signed-out', MURAL_READS_KEY],
    [scope],
  );
  const { data: reads } = useQuery<MuralReads>({
    queryKey,
    queryFn: () => muralReads.load(scope as string),
    enabled: Boolean(scope),
    // a leitura é do aparelho
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
  });
  const mark = useCallback(
    async (thread: MessageThread, until: string) => {
      const active = () => identity.getSnapshot().account?.scope === scope;
      if (!scope || !active()) return;
      // sem gravar, a conversa só continua contando como nova
      const next = await muralReads
        .mark(scope, thread, until)
        .catch(() => null);
      if (next && active()) queryClient.setQueryData(queryKey, next);
    },
    [identity, muralReads, queryClient, queryKey, scope],
  );
  return { reads, mark };
}

/**
 * As conversas das turmas `subjects`: a última mensagem e quantas o aluno
 * ainda não leu. `conversations` é `null` enquanto o servidor não responde:
 * sem a resposta, ninguém sabe dizer que uma turma não tem mensagem.
 */
export function useMural(subjects: readonly AttendedSubjectInfo[]) {
  const { community, muralReads } = useAppServices();
  const { account } = useIdentity();
  const queryClient = useQueryClient();
  // o período sugerido acompanha a virada do dia, como na conversa
  const period = defaultMessagePeriod(account, useToday());
  const { reads } = useMuralReads();
  const scope = account?.scope ?? 'signed-out';
  const threads = useMemo(
    () => subjects.map(subject => threadOf(subject, period)),
    [subjects, period],
  );
  const queryKey = useMemo(
    () => communityKeys.summary(scope, threads),
    [scope, threads],
  );
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const saved = await muralReads.load(scope);
      return community.summary(
        threads.map(thread => ({ thread, since: readUntil(saved, thread) })),
        { signal },
      );
    },
    enabled: Boolean(account) && threads.length > 0,
    retry: (count, error) => count < 1 && isTransientError(error),
  });
  // o menu não desmonta a tela: na volta, a lista vencida é relida
  useFocusEffect(
    useCallback(() => {
      void queryClient.refetchQueries({
        queryKey,
        type: 'active',
        stale: true,
      });
    }, [queryClient, queryKey]),
  );

  const conversations =
    query.data?.flatMap(({ thread, last: known, unread }, index) => {
      const subject = subjects[index];
      if (!subject) return [];
      // a conversa que o aluno abriu depois da lista já traz a mais nova
      const opened = newestMessage(
        queryClient.getQueryData<Message[]>(
          communityKeys.messages(scope, thread),
        ),
      );
      const last =
        opened && (!known || isAfter(opened.createdAt, known.createdAt))
          ? opened
          : known;
      const seen = reads?.read[threadKey(thread)];
      const allSeen = Boolean(last && seen && !isAfter(last.createdAt, seen));
      return [{ subject, last, unread: allSeen ? 0 : unread }];
    }) ?? null;

  return { conversations, query };
}
