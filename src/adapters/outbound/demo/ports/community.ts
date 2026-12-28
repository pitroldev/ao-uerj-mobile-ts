import type {
  MessageBoardPort,
  TeacherDirectoryPort,
} from '@root/modules/community/application/ports';
import type {
  Message,
  MessageThread,
} from '@root/modules/community/domain/models';
import { createDemoClock, type DemoClock } from '../clock';
import { MESSAGE_SEEDS, NEW_FOR_DAYS, teachers } from '../data/community';
import { DEMO_STUDENT_NAME } from '../data/student';

/** "IME02-10892" vale "10892", e a turma "02" vale "2", como no mural real. */
function sameCode(left: string, right: string) {
  const numeric = (value: string) => Number(value.trim().split('-').pop());
  const [a, b] = [numeric(left), numeric(right)];
  return Number.isFinite(a) && Number.isFinite(b)
    ? a === b
    : left.trim() === right.trim();
}

/** Mensagens guardadas; as de exemplo valem para o período corrente. */
type Stored = Omit<Message, 'period'> & { period: string | null };

/**
 * O mural na memória: as mensagens de exemplo e as que se escrevem aqui, até
 * o app fechar. Nada sai do aparelho.
 */
export function createDemoMessageBoard(clock: DemoClock): MessageBoardPort {
  const messages: Stored[] = MESSAGE_SEEDS.map((seed, index) => ({
    id: `demo-message-${index + 1}`,
    authorName: seed.authorName,
    subjectId: seed.subjectId,
    classNumber: seed.classNumber,
    period: null,
    text: seed.text,
    createdAt: clock.daysFromNow(-seed.daysAgo, seed.hour).toISOString(),
  }));
  const inThread = (thread: MessageThread): Message[] =>
    messages
      .map(message => ({
        ...message,
        period: message.period ?? clock.period(),
      }))
      .filter(
        message =>
          message.period === thread.period.trim() &&
          sameCode(message.subjectId, thread.subjectId) &&
          sameCode(message.classNumber, thread.classNumber),
      );
  return {
    read: (thread, options) =>
      clock.respond(() => inThread(thread), options?.signal),
    // sem ninguém escrevendo do outro lado, as novas são as dos últimos dias:
    // a contagem aparece até o aluno abrir a conversa
    summary: (threads, options) =>
      clock.respond(() => {
        const recent = clock.daysFromNow(-NEW_FOR_DAYS, 0).toISOString();
        return threads.map(({ thread }) => {
          const found = inThread(thread);
          return {
            thread,
            last: found.at(-1) ?? null,
            unread: found.filter(
              message =>
                message.createdAt >= recent &&
                message.authorName !== DEMO_STUDENT_NAME,
            ).length,
          };
        });
      }, options?.signal),
    post: (input, options) =>
      clock.respond(() => {
        const message: Message = {
          id: `demo-message-${messages.length + 1}`,
          authorName: input.authorName,
          subjectId: input.subjectId,
          classNumber: input.classNumber,
          period: input.period,
          text: input.text,
          createdAt: new Date(clock.now()).toISOString(),
        };
        messages.push(message);
        return message;
      }, options?.signal),
  };
}

/**
 * Os professores das turmas fictícias. Sem relógio na composição, usa o de
 * agora, com a mesma espera das outras respostas.
 */
export function createDemoTeacherDirectory(
  clock: DemoClock = createDemoClock(Date.now),
): TeacherDirectoryPort {
  const directory = () => teachers(clock.daysFromNow(-3, 9).toISOString());
  return {
    list: options =>
      clock.respond(
        () => directory().map(teacher => teacher.name),
        options?.signal,
      ),
    find: (name, options) =>
      clock.respond(() => {
        const wanted = name.trim().toLocaleLowerCase('pt-BR');
        return (
          directory().find(
            teacher => teacher.name.toLocaleLowerCase('pt-BR') === wanted,
          ) ?? null
        );
      }, options?.signal),
  };
}
