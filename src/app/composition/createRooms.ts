import { termOf } from '@root/modules/academics/domain/rules/term';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import type { RemoteStatus } from '@root/modules/delivery/application/RemoteStatus';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import type { IdentityController } from '@root/modules/identity/application/IdentityController';
import type {
  RoomsServerPort,
  RoomsStorePort,
} from '@root/modules/rooms/application/ports';
import { Rooms } from '@root/modules/rooms/application/Rooms';
import type { StudentSession } from '@root/modules/trust/application/StudentSession';
import { activeAccount } from './savedSchedule';

/** O período como o portal o escreve; às vezes ele não informa ("current"). */
const PERIOD = /^20\d{2}\.[12]$/;

type Dependencies = {
  /** As salas da turma no servidor (todo pedido leva a sessão de aluno). */
  server: RoomsServerPort;
  session: Pick<StudentSession, 'supported'>;
  preferences: RoomsStorePort;
  identity: Pick<IdentityController, 'getSnapshot' | 'subscribe'>;
  remoteStatus: Pick<RemoteStatus, 'getSnapshot' | 'subscribe'>;
  now?: () => number;
};

/**
 * As salas anotadas. Anotar funciona em qualquer aparelho; mandar para a
 * turma, só onde o app entra como aluno (Play ou App Attest). O fim do
 * período, quando tudo se apaga, vem do aviso remoto, que também pode parar
 * a parte da turma.
 */
export function createRooms({
  server,
  session,
  preferences,
  identity,
  remoteStatus,
  now = Date.now,
}: Dependencies) {
  const account = activeAccount(identity);
  const today = () => toIsoDate(new Date(now()));
  const rooms = new Rooms({
    server: session.supported ? server : null,
    store: preferences,
    account,
    term: () => {
      const period = account()?.period;
      if (!period) return null;
      const { status } = remoteStatus.getSnapshot();
      const known = termOf(status?.terms ?? [], period, today());
      if (known) return { period: known.period, until: known.until };
      return PERIOD.test(period) ? { period, until: null } : null;
    },
    paused: () =>
      isFeatureDisabled(remoteStatus.getSnapshot().status, 'class-rooms'),
    now,
    today,
  });
  const load = () => {
    void rooms.load();
  };
  identity.subscribe(load);
  remoteStatus.subscribe(load);
  load();
  return rooms;
}
