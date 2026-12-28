import type {
  Message,
  MessageThread,
  NewMessage,
  ReadThread,
  Teacher,
  ThreadSummary,
} from '../domain/models';

export type RequestOptions = { signal?: AbortSignal };

export interface MessageBoardPort {
  read(thread: MessageThread, options?: RequestOptions): Promise<Message[]>;
  /** A última mensagem de cada conversa e as novas, na ordem do pedido. */
  summary(
    threads: ReadThread[],
    options?: RequestOptions,
  ): Promise<ThreadSummary[]>;
  post(message: NewMessage, options?: RequestOptions): Promise<Message>;
}

export interface TeacherDirectoryPort {
  list(options?: RequestOptions): Promise<string[]>;
  find(name: string, options?: RequestOptions): Promise<Teacher | null>;
}
