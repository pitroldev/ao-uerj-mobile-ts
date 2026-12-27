import type { StudentActor } from '../students/ports.ts';
import type { ClassDay, RoomAnswer, RoomDay, RoomSegment } from './domain.ts';

/** O que o aluno manda: as salas de algumas aulas dele, num período. */
export type RoomAnswers = {
  term: string;
  /** O último dia de aula do período ("AAAA-MM-DD"); `null`: o app não sabe. */
  until: string | null;
  /** Sem trechos, a resposta daquela aula é retirada. */
  answers: (ClassDay & { segments: RoomSegment[] })[];
};

/** Uma sala da lista como a moderação a vê: a aula e quem a disse. */
export type ReviewedRoom = ClassDay & {
  /** `reviewId`: o link da administração. */
  id: string;
  term: string;
  segments: RoomSegment[];
  /** Quem disse, do mais recente ao primeiro. */
  said: { student: string; at: Date }[];
  /** Quantas outras respostas a mesma aula tem. */
  others: number;
};

/** Porta de entrada: as salas que a turma anota. */
export interface Rooms {
  /**
   * A lista do período inteiro. O app procura as turmas do aluno nela, então
   * ler não diz ao servidor quais são.
   */
  list(term: string, actor: StudentActor): Promise<RoomDay[]>;
  /**
   * Anota, confirma, corrige ou retira. 409 `room_limit` com aulas demais no
   * período.
   */
  answer(answers: RoomAnswers, actor: StudentActor): Promise<void>;
  /** O aluno foi banido: as salas que ele anotou saem da lista. */
  dropStudent(studentId: string): Promise<void>;
  /** Para a moderação: as salas da lista, a dita por último primeiro. */
  review(): Promise<ReviewedRoom[]>;
  /** A moderação tira uma sala da lista e diz quantas respostas saíram. */
  remove(id: string): Promise<number>;
}

/** Porta de saída: as respostas, uma por aluno e aula da semana. */
export interface RoomAnswerRepository {
  /** As do período que valem em `now`. */
  listTerm(term: string, now: Date): Promise<RoomAnswer[]>;
  /** As do aluno que valem em `now`, de qualquer período. */
  listByStudent(student: string, now: Date): Promise<RoomAnswer[]>;
  /** As que valem em `now`, da mais nova à mais antiga, até `limit`. */
  listRecent(limit: number, now: Date): Promise<RoomAnswer[]>;
  /** Grava cada resposta no lugar da anterior do aluno para a mesma aula. */
  put(answers: readonly RoomAnswer[]): Promise<void>;
  /** Apaga as destas chaves (`answerId`) e diz quantas havia. */
  remove(ids: readonly string[]): Promise<number>;
  removeAll(student: string): Promise<void>;
}
