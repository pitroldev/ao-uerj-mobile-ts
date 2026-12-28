import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import type { MessageThread } from '../domain/models';
import { isAfter, threadKey, type MuralReads } from '../domain/threads';

/** Chave das leituras do mural nas preferências da conta (o logout a apaga). */
export const MURAL_READS_KEY = 'mural-reads';

type StoredReads = MuralReads & { version: 1 };

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

function parse(stored: unknown): MuralReads | null {
  const { since, read } = (stored ?? {}) as Partial<StoredReads>;
  if (!isDate(since)) return null;
  return {
    since,
    read: Object.fromEntries(
      Object.entries(read && typeof read === 'object' ? read : {}).filter(
        ([, until]) => isDate(until),
      ),
    ),
  };
}

/**
 * Até onde o aluno leu cada conversa do mural, só no aparelho: é o que diz
 * quantas mensagens são novas. O servidor recebe a data no pedido da lista e
 * não a guarda.
 */
export class MuralReadRecords {
  constructor(
    private readonly store: PreferencesStore,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Na primeira vez, o que já está no mural conta como lido; sem conseguir
   * ler o aparelho, também: melhor não dizer que algo é novo sem saber.
   */
  async load(scope: string): Promise<MuralReads> {
    try {
      const saved = parse(await this.store.read(scope, MURAL_READS_KEY));
      return saved ?? (await this.change(scope, reads => reads));
    } catch {
      return this.fromNow();
    }
  }

  /** O aluno viu esta conversa até `until`. Só o período dela continua aqui. */
  mark(
    scope: string,
    thread: MessageThread,
    until: string,
  ): Promise<MuralReads> {
    const key = threadKey(thread);
    return this.change(scope, reads => {
      const before = reads.read[key];
      if (before && !isAfter(until, before)) return reads;
      const samePeriod = Object.entries(reads.read).filter(([other]) =>
        other.startsWith(`${thread.period}/`),
      );
      return {
        ...reads,
        read: { ...Object.fromEntries(samePeriod), [key]: until },
      };
    });
  }

  private async change(
    scope: string,
    change: (reads: MuralReads) => MuralReads,
  ): Promise<MuralReads> {
    const { since, read } = await this.store.update<StoredReads>(
      scope,
      MURAL_READS_KEY,
      current => ({
        version: 1,
        ...change(parse(current) ?? this.fromNow()),
      }),
    );
    return { since, read };
  }

  private fromNow(): MuralReads {
    return { since: new Date(this.now()).toISOString(), read: {} };
  }
}
