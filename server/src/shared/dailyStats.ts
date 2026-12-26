/**
 * As contagens de um dia de São Paulo, só números: nenhum aluno, texto, lugar
 * ou hora exata. Cada módulo diz o que conta (`Key`).
 */
export type DailyStats<Key extends string> = {
  /** AAAA-MM-DD. */
  day: string;
  counts: Partial<Record<Key, number>>;
};

/** Porta de saída: as contagens do dia. */
export interface DailyStatsRepository<Key extends string> {
  /** Soma as contagens ao dia; o banco apaga o dia em `until`. */
  add(
    day: string,
    counts: Partial<Record<Key, number>>,
    until: Date,
  ): Promise<void>;
  /** Os `days` dias mais novos que têm contagem, do mais novo ao mais antigo. */
  listRecent(days: number): Promise<DailyStats<Key>[]>;
}

/** Os números ficam meio ano. */
export const STATS_RETENTION_MS = 183 * 24 * 60 * 60 * 1000;
