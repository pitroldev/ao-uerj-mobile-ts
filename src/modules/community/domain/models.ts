export const MAX_MESSAGE_LENGTH = 2000;

export type Message = {
  id: string;
  authorName: string;
  subjectId: string;
  period: string;
  classNumber: string;
  text: string;
  createdAt: string;
};

export type MessageThread = {
  subjectId: string;
  period: string;
  classNumber: string;
};

/** Uma conversa e até onde o aluno a leu (a data da última que ele viu). */
export type ReadThread = { thread: MessageThread; since: string };

/** Uma conversa na lista do mural: a última mensagem e as que são novas. */
export type ThreadSummary = {
  thread: MessageThread;
  last: Message | null;
  unread: number;
};

export type NewMessage = MessageThread & { authorName: string; text: string };

export type Teacher = {
  id: string;
  name: string;
  updatedAt: string;
  subjects: {
    id: string;
    name: string;
    classes: { number: string; location: string }[];
  }[];
};
