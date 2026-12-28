import type { MessageThread } from '../domain/models';
import { threadKey } from '../domain/threads';

export const communityKeys = {
  messages: (scope: string, thread: MessageThread) =>
    [
      'community',
      scope,
      'messages',
      thread.period,
      thread.subjectId,
      thread.classNumber,
    ] as const,
  /** A lista do mural: muda com o período e com as turmas. */
  summary: (scope: string, threads: readonly MessageThread[]) =>
    ['community', scope, 'summary', ...threads.map(threadKey)] as const,
  teachers: (scope: string) => ['community', scope, 'teachers'] as const,
  teacher: (scope: string, name: string) =>
    ['community', scope, 'teacher', name] as const,
};
