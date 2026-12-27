import type { ClassDay, RoomDay, RoomSegment } from '../domain/rooms';

/** O período das aulas, como o servidor o guarda. */
export type RoomsTerm = {
  /** "2026.2". */
  period: string;
  /** O último dia de aula ("AAAA-MM-DD"), se o app sabe: aí tudo se apaga. */
  until: string | null;
};

/** O que o aluno diz de uma aula. Sem trechos, a resposta dele é retirada. */
type SentAnswer = ClassDay & { segments: RoomSegment[] };

/**
 * As salas da turma no servidor (pitrol.dev/aouerj/v2/rooms). Todo pedido
 * leva a sessão de aluno. O que o servidor não aceita vem como
 * `INVALID_INPUT`; rede, sessão e servidor fora, como os outros `AppError`.
 */
export interface RoomsServerPort {
  /**
   * As respostas do período inteiro: o app procura as aulas do aluno nelas,
   * então o pedido não diz quais são.
   */
  list(period: string): Promise<RoomDay[]>;
  answer(term: RoomsTerm, answers: SentAnswer[]): Promise<void>;
}

/** As preferências da conta (o logout apaga). */
export interface RoomsStorePort {
  read<T>(scope: string, key: string): Promise<T | null>;
  write<T>(scope: string, key: string, value: T): Promise<void>;
}
