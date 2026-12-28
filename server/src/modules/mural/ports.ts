import type {
  Message,
  MessageThread,
  NewMessage,
  ReadThread,
  ThreadSummary,
} from './domain.ts';

/** Porta de entrada: o que o mural oferece. */
export interface Mural {
  /** A página mais recente da conversa, da mais antiga para a mais nova. */
  listThread(thread: MessageThread): Promise<Message[]>;
  /** A última mensagem de cada conversa e quantas `reader` ainda não leu. */
  summary(
    threads: ReadThread[],
    reader: string | null,
  ): Promise<ThreadSummary[]>;
  post(message: NewMessage): Promise<Message>;
}

/** Porta de saída: onde as mensagens ficam. */
export interface MessageRepository {
  /** As `limit` mais recentes da conversa, da mais antiga para a mais nova. */
  listThread(thread: MessageThread, limit: number): Promise<Message[]>;
  /** Quantas chegaram depois de `since`, sem as de `except`; para em `limit`. */
  countSince(
    thread: MessageThread,
    since: Date,
    options: { except: string | null; limit: number },
  ): Promise<number>;
  create(message: NewMessage): Promise<Message>;
}
