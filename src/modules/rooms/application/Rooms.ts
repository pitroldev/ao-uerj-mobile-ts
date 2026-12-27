import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { AppError } from '@root/shared/errors/AppError';
import type { DraftAnswer } from '../domain/roomDraft';
import {
  classDayKey,
  classDayOf,
  needsClassRooms,
  NO_ROOMS,
  parseClassDay,
  segmentsKey,
  sharedSegments,
  withRooms,
  type ClassRooms,
  type RoomNote,
  type RoomOption,
  type RoomSegment,
  type RoomsMemory,
} from '../domain/rooms';
import type { RoomsServerPort, RoomsStorePort, RoomsTerm } from './ports';
import { ownDays, readRooms, ROOMS_KEY, type RoomsState } from './roomsState';

/** As salas da turma mudam pouco: uma leitura vale por meia hora. */
const FRESH_MS = 30 * 60 * 1000;
/** Quanto a folha espera o envio: depois disso, ele segue sem ninguém olhar. */
const PATIENCE_MS = 4000;

type Owner = { scope: string; period: string };

/**
 * Onde a resposta do aluno chegou:
 * - `sent`: a turma já vê;
 * - `waiting`: guardada, e vai para a turma quando der;
 * - `private`: só neste celular.
 */
export type RoomDelivery = 'sent' | 'waiting' | 'private';

export type RoomsSnapshot = {
  /** A conta das salas lidas (`null`: ainda não lidas). */
  scope: string | null;
  memory: RoomsMemory;
  /** Dá para mandar à turma: há sessão de aluno e o app sabe o período. */
  canShare: boolean;
};

type Dependencies = {
  /** `null` sem a sessão de aluno: a anotação fica só no celular. */
  server: RoomsServerPort | null;
  store: RoomsStorePort;
  account: () => Owner | null | undefined;
  /** O período das aulas; `null` enquanto o app não o sabe. */
  term: () => RoomsTerm | null;
  /** O aviso remoto parou a parte da turma: só vale o que é do aluno. */
  paused?: () => boolean;
  now: () => number;
  /** O dia de hoje, "AAAA-MM-DD" no fuso do aparelho. */
  today: () => string;
};

const NOTHING: RoomsSnapshot = {
  scope: null,
  memory: NO_ROOMS,
  canShare: false,
};

/** Espera a tarefa, mas não mais que `ms`. */
const patiently = (task: Promise<void>, ms: number) =>
  new Promise<void>(resolve => {
    const timer = setTimeout(resolve, ms);
    void task.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });

/** O servidor não aceita esta resposta: mandar de novo não muda nada. */
const refused = (error: unknown) =>
  error instanceof AppError &&
  (error.code === 'INVALID_INPUT' || error.code === 'STUDENT_BANNED');

/** O que a turma recebe de uma anotação; vazio, nada (ou deixa de ver). */
const visible = (note: RoomNote | undefined): RoomSegment[] =>
  note?.shared ? sharedSegments(note.segments) : [];

/**
 * As salas anotadas: as do aluno, guardadas no aparelho, e as da turma, que
 * vêm do servidor. O que ele escreve vale na hora e segue para a turma quando
 * há internet. Ninguém da turma vê quem anotou.
 */
export class Rooms {
  private snapshot: RoomsSnapshot = NOTHING;
  private listeners = new Set<() => void>();
  /** As gravações da preferência, uma de cada vez. */
  private writing: Promise<unknown> = Promise.resolve();
  /** O envio em andamento: dois juntos poderiam chegar fora de ordem. */
  private sending: Promise<void> = Promise.resolve();
  /** As aulas do aluno: só as respostas delas ficam no celular. */
  private classes: ReadonlySet<string> = new Set();

  constructor(private readonly dependencies: Dependencies) {}

  getSnapshot = (): RoomsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Lê do aparelho as salas da conta ativa (ao abrir e ao trocar de conta). */
  load(): Promise<void> {
    const task = this.writing.then(async () => {
      const owner = this.dependencies.account();
      if (owner) this.publish(owner.scope, await this.read(owner));
      else if (owner === null) this.show(NOTHING);
    });
    this.writing = task.catch(() => undefined);
    return task;
  }

  /** A grade da conta com as salas que valem nela. */
  apply(
    scope: string,
    schedule: AttendedClassesSchedule[],
  ): AttendedClassesSchedule[] {
    return this.snapshot.scope === scope
      ? withRooms(schedule, this.snapshot.memory)
      : schedule;
  }

  /**
   * Manda o que ficou para trás e relê as salas da turma, se alguma aula está
   * sem sala certa e a última leitura já passou (ou com `force`). Sem
   * internet, vale o que está guardado.
   */
  async refresh(
    schedule: readonly AttendedClassesSchedule[],
    { force = false }: { force?: boolean } = {},
  ): Promise<void> {
    const owner = this.dependencies.account();
    if (!owner || !this.canShare()) return;
    this.classes = new Set(
      schedule.flatMap(item => {
        const day = classDayOf(item);
        return day ? [classDayKey(day)] : [];
      }),
    );
    await this.deliver(owner);
    const state = await this.read(owner);
    const age = this.dependencies.now() - state.readAt;
    if (!needsClassRooms(schedule, state)) return;
    if (force || age < 0 || age >= FRESH_MS) await this.readClass(owner);
  }

  /**
   * Guarda o que o aluno escreveu na folha. `shared`: a turma vê as salas com
   * número; senão, ficam só aqui (e a turma deixa de ver o que já via).
   */
  async save(
    answers: readonly DraftAnswer[],
    shared: boolean,
  ): Promise<RoomDelivery> {
    const allowed = shared && this.canShare();
    return this.answer(
      answers.map(({ key, segments, official }) => [
        key,
        segments.length
          ? {
              segments,
              origin: this.confirms(key, segments) ? 'confirmed' : 'wrote',
              shared: allowed && sharedSegments(segments).length > 0,
              over: official,
              kept: null,
            }
          : null,
      ]),
    );
  }

  /** "É isso" e as opções da turma dividida; "Usar 6029 F" (`switched`). */
  agree(
    rooms: ClassRooms,
    { segments }: Pick<RoomOption, 'segments'>,
    origin: 'confirmed' | 'switched' = 'confirmed',
  ): Promise<RoomDelivery> {
    return this.answer([
      [
        classDayKey(rooms.day),
        {
          segments,
          origin,
          shared: this.canShare(),
          over: rooms.official,
          kept: null,
        },
      ],
    ]);
  }

  /** "Manter a minha": a do aluno volta a valer, e o aviso não se repete. */
  async keep(rooms: ClassRooms): Promise<void> {
    const { note, news } = rooms;
    const owner = this.dependencies.account();
    if (!note || !owner) return;
    const key = classDayKey(rooms.day);
    await this.update(owner, state => ({
      ...state,
      notes: {
        ...state.notes,
        [key]: {
          ...note,
          over: rooms.official,
          kept:
            news?.kind === 'class'
              ? segmentsKey(news.option.segments)
              : note.kept,
        },
      },
    }));
  }

  /** "Certo": vale a do Aluno Online, e a anotação sai. */
  accept(rooms: ClassRooms): Promise<RoomDelivery> {
    return this.answer([[classDayKey(rooms.day), null]]);
  }

  private paused(): boolean {
    return this.dependencies.paused?.() ?? false;
  }

  private canShare(): boolean {
    const { server, term } = this.dependencies;
    return server !== null && !this.paused() && term() !== null;
  }

  /** A resposta é a mesma que um colega já deu. */
  private confirms(key: string, segments: readonly RoomSegment[]): boolean {
    const day = this.snapshot.memory.days.find(
      entry => classDayKey(entry) === key,
    );
    return Boolean(
      day?.options.some(
        option =>
          option.others > 0 &&
          segmentsKey(option.segments) === segmentsKey(segments),
      ),
    );
  }

  /** Guarda as respostas (`null` apaga) e manda as que mudam para a turma. */
  private async answer(
    answers: readonly (readonly [string, RoomNote | null])[],
  ): Promise<RoomDelivery> {
    const owner = this.dependencies.account();
    if (!owner) return 'private';
    const { days } = this.snapshot.memory;
    await this.update(owner, state => {
      const notes = { ...state.notes };
      const outbox = new Set(state.outbox);
      for (const [key, note] of answers) {
        // a turma já via: a resposta que o aparelho perdeu também conta
        const seen =
          notes[key]?.shared ||
          days.some(
            day =>
              classDayKey(day) === key &&
              day.options.some(option => option.mine),
          );
        if (note) notes[key] = note;
        else delete notes[key];
        if (note?.shared || seen) outbox.add(key);
      }
      return {
        ...state,
        notes,
        outbox: [...outbox],
        until: this.dependencies.term()?.until ?? state.until,
      };
    });
    const pending = () =>
      answers.some(([key]) => this.snapshot.memory.outbox.includes(key));
    if (pending()) {
      const sent = this.deliver(owner).then(() => {
        // a contagem da turma mudou
        if (!pending()) void this.readClass(owner);
      });
      await patiently(sent, PATIENCE_MS);
    }
    if (pending()) return 'waiting';
    return answers.some(([key]) => this.snapshot.memory.notes[key]?.shared)
      ? 'sent'
      : 'private';
  }

  /** Manda as respostas que ainda não chegaram, um envio por vez. */
  private deliver(owner: Owner): Promise<void> {
    this.sending = this.sending.then(() =>
      // sem internet ou com o servidor fora, a fila fica para a próxima
      this.send(owner).catch(() => undefined),
    );
    return this.sending;
  }

  private async send(owner: Owner): Promise<void> {
    const { server } = this.dependencies;
    const term = this.dependencies.term();
    const { outbox, notes } = await this.read(owner);
    if (!server || !term || this.paused() || !outbox.length) return;
    const answers = outbox.flatMap(key => {
      const day = parseClassDay(key);
      return day ? [{ key, day, segments: visible(notes[key]) }] : [];
    });
    const post = (list: typeof answers) =>
      server.answer(
        term,
        list.map(({ day, segments }) => ({ ...day, segments })),
      );
    const rejected = new Set<string>();
    await post(answers).catch(async (error: unknown) => {
      if (!refused(error)) throw error;
      // uma sala que o servidor não aceita não segura as outras
      for (const answer of answers)
        await post([answer]).catch((reason: unknown) => {
          if (!refused(reason)) throw reason;
          rejected.add(answer.key);
        });
    });
    await this.update(owner, state => {
      const next = { ...state.notes };
      for (const key of rejected)
        if (next[key]) next[key] = { ...next[key], shared: false };
      return {
        ...state,
        notes: next,
        // a lista guardada é de antes: a minha resposta agora é a que foi
        days: state.days.map(day => {
          const answer = answers.find(({ key }) => key === classDayKey(day));
          if (!answer) return day;
          const mine = rejected.has(answer.key)
            ? null
            : segmentsKey(answer.segments);
          return {
            ...day,
            options: day.options.map(option => ({
              ...option,
              mine: segmentsKey(option.segments) === mine,
            })),
          };
        }),
        // o que mudou enquanto ia continua na fila
        outbox: state.outbox.filter(
          key =>
            !rejected.has(key) &&
            !answers.some(
              answer =>
                answer.key === key &&
                segmentsKey(answer.segments) ===
                  segmentsKey(visible(state.notes[key])),
            ),
        ),
      };
    });
  }

  private async readClass(owner: Owner): Promise<void> {
    const { server } = this.dependencies;
    const term = this.dependencies.term();
    if (!server || !term) return;
    const days = await server.list(term.period).catch(() => null);
    if (!days) return;
    await this.update(owner, state => ({
      ...state,
      days: ownDays(days, this.classes),
      until: term.until,
      readAt: this.dependencies.now(),
    }));
  }

  private async read(owner: Owner): Promise<RoomsState> {
    const raw = await this.dependencies.store
      .read<unknown>(owner.scope, ROOMS_KEY)
      .catch(() => null);
    return readRooms(raw, owner.period, this.dependencies.today());
  }

  /** Lê, muda e grava a preferência da conta, uma vez por vez. */
  private update(
    owner: Owner,
    change: (state: RoomsState) => RoomsState,
  ): Promise<void> {
    const task = this.writing.then(async () => {
      // quem saiu já teve tudo apagado: uma resposta atrasada não regrava
      if (this.dependencies.account()?.scope !== owner.scope) return;
      const state = change(await this.read(owner));
      await this.dependencies.store.write(owner.scope, ROOMS_KEY, state);
      this.publish(owner.scope, state);
    });
    this.writing = task.catch(() => undefined);
    return task;
  }

  private publish(scope: string, { notes, days, outbox }: RoomsMemory) {
    this.show({
      scope,
      memory: { notes, days: this.paused() ? [] : days, outbox },
      canShare: this.canShare(),
    });
  }

  private show(next: RoomsSnapshot) {
    if (JSON.stringify(next) === JSON.stringify(this.snapshot)) return;
    this.snapshot = next;
    this.listeners.forEach(listener => listener());
  }
}
