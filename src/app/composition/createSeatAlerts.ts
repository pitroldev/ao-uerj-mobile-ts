import { AppState } from 'react-native';
import type { QueryClient } from '@tanstack/react-query';

import type { AcademicRecordsPort } from '@root/modules/academics/application/ports';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import { CHECK_STATE_KEY } from '@root/modules/notifications/application/NotificationSettings';
import type { PermissionState } from '@root/modules/notifications/application/ports';
import { normalizeCheckState } from '@root/modules/notifications/domain/checkState';
import type { NotificationContent } from '@root/modules/notifications/domain/messages';
import type { SeatAlertsServerPort } from '@root/modules/seat-alerts/application/ports';
import { SavedSeatAlerts } from '@root/modules/seat-alerts/application/SavedSeatAlerts';
import { SeatAlerts } from '@root/modules/seat-alerts/application/SeatAlerts';
import { SeatWatch } from '@root/modules/seat-alerts/application/SeatWatch';
import { onSubjectRead, type CacheOwner } from './savedSchedule';

type Dependencies = {
  server: SeatAlertsServerPort;
  records: Pick<AcademicRecordsPort, 'getSubjectDetails'>;
  queryClient: QueryClient;
  preferences: Pick<PreferencesStore, 'read' | 'update'>;
  account: () => CacheOwner | null | undefined;
  /** Conta salva (keychain), lida sem o portal. */
  savedScope: () => Promise<string | null>;
  requestPermission: () => Promise<PermissionState>;
  /** iPhone: o token de push; `null` no Android. */
  token: (() => Promise<string | null>) | null;
  /** Android: o aviso do celular; `null` no iPhone. */
  notify: ((content: NotificationContent) => Promise<void>) | null;
  /** A tarefa do aparelho de 15 em 15 minutos. */
  setWatch: (on: boolean) => Promise<void>;
  disabled: () => boolean;
  now?: () => number;
};

const onScreen = () => AppState.currentState === 'active';

/**
 * O aviso de vaga: a cópia do aparelho, o que as telas usam e a rodada sem
 * tela. As páginas de disciplina que o app lê no portal, por qualquer tela,
 * passam por aqui para ajudar quem espera vaga nelas.
 */
export function createSeatAlerts({
  server,
  records,
  queryClient,
  preferences,
  account,
  savedScope,
  requestPermission,
  token,
  notify,
  setWatch,
  disabled,
  now = Date.now,
}: Dependencies) {
  // sem tela, a rodada começa antes de a conta ser restaurada: vale a salva
  const currentScope = async () => {
    const owner = account();
    return owner === undefined ? savedScope() : (owner?.scope ?? null);
  };
  const saved = new SavedSeatAlerts({ store: preferences, currentScope, now });
  const alerts = new SeatAlerts({
    server,
    saved,
    requestPermission,
    token,
    setWatch,
    account,
    disabled,
    onScreen,
  });
  const watch = new SeatWatch({
    server,
    saved,
    records,
    remember: (subjectId, subject) => {
      const owner = account();
      if (owner)
        queryClient.setQueryData(
          academicKeys.details(owner.scope, owner.period, subjectId),
          subject,
        );
    },
    notify,
    setWatch,
    savedScope,
    signInPaused: async scope => {
      const { lastOutcome, pausedUntil } = normalizeCheckState(
        await preferences.read<unknown>(scope, CHECK_STATE_KEY),
      );
      return (
        lastOutcome === 'signed-out' &&
        pausedUntil !== null &&
        now() < pausedUntil
      );
    },
    disabled,
    now,
  });
  onSubjectRead(queryClient, account, (subjectId, subject) => {
    void alerts.observe(subjectId, subject);
  });

  /** O app na tela: os avisos de agora e a vaga de que o aluno não sabe. */
  const opened = async () => {
    await alerts.opened();
    const scope = account()?.scope;
    if (scope) await watch.tell(scope);
  };

  return {
    alerts,
    watch,
    opened,
    /** Este aparelho espera alguma vaga: a tarefa dele não pode parar. */
    async needsWatch(): Promise<boolean> {
      const scope = await currentScope();
      if (!scope || disabled()) return false;
      return (await saved.read(scope)).alerts.length > 0;
    },
    /** Na abertura do app (ou no login), assim que a conta é conhecida. */
    start(subscribeAccount: (listener: () => void) => () => void) {
      let known: string | null = null;
      const follow = () => {
        const scope = account()?.scope ?? null;
        if (scope === known || !onScreen()) return;
        known = scope;
        if (scope) void opened();
      };
      subscribeAccount(follow);
      follow();
    },
  };
}
