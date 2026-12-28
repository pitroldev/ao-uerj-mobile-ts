import type { Message, MessageThread } from './models';

/** Uma conversa do mural num texto só: a chave das datas de leitura. */
export const threadKey = (thread: MessageThread): string =>
  [thread.period, thread.subjectId, thread.classNumber].join('/');

/** Até onde o aluno leu cada conversa, só no aparelho. */
export type MuralReads = {
  /** O que chegou antes de o aluno abrir o mural aqui não conta como novo. */
  since: string;
  /** Por conversa, a data da última mensagem que ele viu. */
  read: Record<string, string>;
};

/** Até onde o aluno leu esta conversa. */
export const readUntil = (reads: MuralReads, thread: MessageThread): string =>
  reads.read[threadKey(thread)] ?? reads.since;

/** Se uma data ("AAAA-MM-DDTHH:MM…Z") é mais nova que a outra. */
export const isAfter = (date: string, other: string): boolean =>
  Date.parse(date) > Date.parse(other);

/** A mais nova de uma conversa; o servidor as manda em ordem. */
export const newestMessage = (
  messages: readonly Message[] | undefined,
): Message | null => messages?.at(-1) ?? null;
