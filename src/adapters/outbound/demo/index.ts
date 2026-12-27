/*
 * A conta de demonstração: as mesmas portas do Aluno Online e do nosso
 * servidor, respondidas no aparelho com um aluno fictício. Quem a escolhe é
 * a troca da composição (src/app/composition/backend/switchBackend.ts); nada
 * fora dela importa esta pasta.
 *
 * Regras (ver docs/funcionalidades.md, "Conta de demonstração"):
 * - nenhuma requisição ao Aluno Online e nenhuma identidade no servidor;
 * - nada do que se faz aqui sai do aparelho (mensagens, saídas, avisos ficam
 *   na memória até o app fechar);
 * - dados inventados (nenhum professor, aluno ou mensagem de verdade) e
 *   datas contadas a partir de hoje, para a conta nunca envelhecer.
 */
import { createDemoClock } from './clock';
import { createDemoAuthentication } from './ports/authentication';
import { createDemoCampus, createDemoCampusPush } from './ports/campus';
import {
  createDemoPortalPush,
  createDemoPortalReturn,
} from './ports/portalPush';
import {
  createDemoCompanion,
  createDemoCompanionWatch,
} from './ports/companion';
import {
  createDemoMessageBoard,
  createDemoTeacherDirectory,
} from './ports/community';
import { createDemoDepartures } from './ports/departures';
import { createDemoDocuments } from './ports/documents';
import { createDemoIdeas } from './ports/ideas';
import { createDemoRecords } from './ports/records';
import { createDemoRooms } from './ports/rooms';
import { createDemoSeatAlerts, createDemoSeats } from './ports/seatAlerts';
import { createDemoStudentSessionApi } from './ports/studentSession';

/**
 * O `Backend` da demo. Carregado só por `loadDemoBackend` (um `require`
 * que o knip não segue).
 * @public
 */
export function createDemoBackend(now: () => number = Date.now) {
  const clock = createDemoClock(now);
  // a vaga que abre: a mesma na página da disciplina e no aviso
  const seats = createDemoSeats(now);
  return {
    authentication: createDemoAuthentication(clock),
    records: createDemoRecords(clock, seats),
    documents: createDemoDocuments(clock),
    // sem portal: sempre "no ar", e nenhum aviso de queda
    portalProbe: { status: async () => 200 },
    portalStatus: { read: async () => null },
    messageBoard: createDemoMessageBoard(clock),
    teacherDirectory: createDemoTeacherDirectory(clock),
    // o relato mostra o sucesso e não vai a lugar nenhum
    errorReporter: { submit: async () => undefined },
    // nenhuma página do portal: a demo não tem portal
    portalPages: { capture: async () => ({ pages: [], failures: {} }) },
    companion: createDemoCompanion(clock),
    departures: createDemoDepartures(now),
    companionWatch: createDemoCompanionWatch(),
    campus: createDemoCampus(clock),
    campusPush: createDemoCampusPush(),
    rooms: createDemoRooms(clock),
    seatAlerts: createDemoSeatAlerts(clock, seats),
    portalReturn: createDemoPortalReturn(),
    portalPush: createDemoPortalPush(),
    // as sugestões de mentira: mandar e somar só mudam a lista daqui
    ideas: createDemoIdeas(clock),
    studentSessionApi: createDemoStudentSessionApi(),
  };
}
