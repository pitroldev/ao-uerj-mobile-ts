import { THREAD_PAGE, UNREAD_LIMIT } from './domain.ts';
import type { MessageRepository, Mural } from './ports.ts';

export function createMural(messages: MessageRepository): Mural {
  return {
    listThread: thread => messages.listThread(thread, THREAD_PAGE),
    summary: (threads, reader) =>
      Promise.all(
        threads.map(async ({ thread, since }) => {
          const [last = null] = await messages.listThread(thread, 1);
          // sem mensagem nova, a conta nem precisa ir ao banco
          const unread =
            since && last && last.createdAt > since
              ? await messages.countSince(thread, since, {
                  except: reader,
                  limit: UNREAD_LIMIT,
                })
              : 0;
          return { thread, last, unread };
        }),
      ),
    post: message => messages.create(message),
  };
}
