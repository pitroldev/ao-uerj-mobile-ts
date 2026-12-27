import { AppState } from 'react-native';
import type { QueryClient } from '@tanstack/react-query';

import { createNativeNotifications } from '@root/adapters/outbound/native/NativeNotifications';
import type { AcademicRecordsPort } from '@root/modules/academics/application/ports';
import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import type { RemoteStatus } from '@root/modules/delivery/application/RemoteStatus';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import type { DocumentsPort } from '@root/modules/documents/application/ports';
import type { IdentityController } from '@root/modules/identity/application/IdentityController';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import {
  NotificationSettings,
  PREFERENCES_KEY,
} from '@root/modules/notifications/application/NotificationSettings';
import { PortalCheck } from '@root/modules/notifications/application/PortalCheck';
import { GoodNews } from '@root/modules/notifications/application/GoodNews';
import { PortalReturnAlert } from '@root/modules/notifications/application/PortalReturnAlert';
import type {
  AcademicCachePort,
  ActiveAccount,
  CachedResource,
  NotificationDevicePort,
  PortalReturnServerPort,
  PushRegistrationServerPort,
  RemoteSwitch,
} from '@root/modules/notifications/application/ports';
import { reminderText } from '@root/modules/notifications/presentation/reminderText';
import type { ClassGrade } from '@root/modules/academics/domain/models';
import type { EvaluationRecords } from '@root/modules/evaluations/application/EvaluationRecords';
import { buildEvaluationReminderPlan } from '@root/modules/evaluations/domain/reminders';
import type { Departures } from '@root/modules/companion/application/Departures';
import type { CompanionCalls } from '@root/modules/companion/application/CompanionCalls';
import { CompanionWatch } from '@root/modules/companion/application/CompanionWatch';
import type { CompanionWatchServerPort } from '@root/modules/companion/application/ports';
import { buildCompanionReminderPlan } from '@root/modules/companion/domain/reminders';
import { companionReminderText } from '@root/modules/companion/presentation/companionText';
import {
  evaluationReminderText,
  gradesBySubject,
} from '@root/modules/evaluations/presentation/scheduleLookup';
import { evaluationsQueryKey } from '@root/modules/evaluations/presentation/queryKeys';
import type { CampusNow } from '@root/modules/campus-now/application/CampusNow';
import { CampusWatch } from '@root/modules/campus-now/application/CampusWatch';
import {
  DEVICE_SCOPE,
  PushRegistration,
} from '@root/modules/notifications/application/PushRegistration';
import type { CampusPushServerPort } from '@root/modules/campus-now/application/ports';
import {
  askNotification,
  confirmedNotification,
  levelNotification,
  thanksNotification,
} from '@root/modules/campus-now/presentation/campusNowText';
import { normalizeNotificationPreferences } from '@root/modules/notifications/domain/preferences';
import type { SeatAlertsServerPort } from '@root/modules/seat-alerts/application/ports';
import {
  activeAccount,
  onSavedResourceChange,
  onSavedScheduleChange,
  readSavedSchedule,
  type ScheduleRooms,
} from './savedSchedule';
import { createSeatAlerts } from './createSeatAlerts';

type Dependencies = {
  queryClient: QueryClient;
  identity: IdentityController;
  preferences: PreferencesStore;
  records: AcademicRecordsPort;
  /** Provas e trabalhos anotados (só no aparelho): os lembretes saem daqui. */
  evaluations: Pick<EvaluationRecords, 'read' | 'setDone'>;
  documents: Pick<DocumentsPort, 'list'>;
  remoteStatus: Pick<RemoteStatus, 'getSnapshot' | 'subscribe'>;
  /** As salas anotadas: os lembretes saem com elas. */
  rooms: ScheduleRooms;
  flushCache: () => Promise<void>;
  /** Conta salva (keychain), lida sem o portal. */
  savedScope: () => Promise<string | null>;
  /** Requisição leve ao portal, sem login: `true` se ele respondeu. */
  probePortal: () => Promise<boolean>;
  /** As saídas atuais e as participações ainda válidas de versões anteriores. */
  departures?: Pick<
    Departures,
    'status' | 'act' | 'load' | 'getSnapshot' | 'subscribe'
  >;
  companion?: Pick<CompanionCalls, 'load' | 'getSnapshot' | 'subscribe'>;
  /**
   * Agora no campus: a lista (com a sessão de aluno) e as escolhas do
   * aparelho, para o "ainda está lá?" e os avisos dos avisos do aluno.
   */
  campusNow?: Pick<
    CampusNow,
    'supported' | 'list' | 'getSnapshot' | 'subscribe' | 'load'
  >;
  /** O pedido de "Me avise" no servidor, para o push do iPhone. */
  companionWatchServer?: CompanionWatchServerPort;
  /** O registro do iPhone para o push do Agora no campus. */
  campusPushServer?: CampusPushServerPort;
  /** "Avisar quando voltar" por push do servidor (iPhone). */
  portalReturnServer?: PortalReturnServerPort;
  /** O registro do iPhone para o cutucão da verificação no portal. */
  portalPushServer?: PushRegistrationServerPort;
  /** O aviso de vaga no servidor; `null` sem a sessão de aluno. */
  seatAlertsServer?: SeatAlertsServerPort | null;
  device?: NotificationDevicePort | null;
};

/** O escopo da conta, fora do Keychain, para a rodada do campus no iPhone. */
const BACKGROUND_ACCOUNT_KEY = 'background-account';
/** Este iPhone está registrado para o push do Agora no campus. */
const CAMPUS_PUSH_KEY = 'campus-push';
/** Este iPhone está registrado para o cutucão da verificação no portal. */
const PORTAL_PUSH_KEY = 'portal-push';

/**
 * A conta da rodada do Agora no campus no iPhone, que o push silencioso abre
 * com a tela bloqueada: a conta salva fica no Keychain, que só abre com o
 * aparelho desbloqueado. O escopo (um id aleatório, sem a matrícula) fica
 * também nas preferências do aparelho, gravado no login e apagado na saída
 * (uma restauração que falhou, como a do Keychain fechado, não apaga). A
 * rodada usa o Keychain e, só quando ele não abre, esta cópia; a sessão de
 * aluno vem do cofre, que abre depois do primeiro desbloqueio.
 */
function mirrorBackgroundScope(
  identity: Pick<IdentityController, 'getSnapshot' | 'subscribe'>,
  preferences: PreferencesStore,
  savedScope: () => Promise<string | null>,
): () => Promise<string | null> {
  let written: string | null | undefined;
  const follow = () => {
    const { status, account, error } = identity.getSnapshot();
    const scope =
      status === 'signedIn' || status === 'refreshing'
        ? account.scope
        : status === 'signedOut' && !error
          ? null
          : undefined;
    if (scope === undefined || scope === written) return;
    written = scope;
    void preferences
      .write(DEVICE_SCOPE, BACKGROUND_ACCOUNT_KEY, scope)
      .catch(() => {
        written = undefined;
      });
  };
  identity.subscribe(follow);
  follow();
  return async () => {
    try {
      return await savedScope();
    } catch {
      const mirrored = await preferences
        .read<unknown>(DEVICE_SCOPE, BACKGROUND_ACCOUNT_KEY)
        .catch(() => null);
      return typeof mirrored === 'string' && mirrored ? mirrored : null;
    }
  };
}

/**
 * Avisos: preferências por conta, lembretes de aula e a verificação no
 * portal. A verificação lê e grava o cache das consultas, o mesmo que as
 * telas usam: o que o app já mostrou não vira aviso, e o que ela leu aparece
 * no app sem nova consulta.
 */
export function createNotifications({
  queryClient,
  identity,
  preferences,
  records,
  evaluations,
  documents,
  remoteStatus,
  rooms,
  flushCache,
  savedScope,
  probePortal,
  companion,
  departures,
  campusNow,
  companionWatchServer,
  campusPushServer,
  portalReturnServer,
  portalPushServer,
  seatAlertsServer = null,
  device = createNativeNotifications(),
}: Dependencies) {
  const campusDisabled = () =>
    isFeatureDisabled(remoteStatus.getSnapshot().status, 'campus');
  // as tarefas sem tela no portal: WorkManager no Android, BGTaskScheduler no
  // iPhone; as leituras a cada 15 minutos (Companhia agora e Agora no
  // campus), só no Android
  const background = device?.backgroundChecks ? device : null;
  const watching = background?.frequentWatches ? background : null;
  const account = activeAccount(identity);
  // iPhone: o push do servidor no lugar das leituras a cada 15 minutos
  const pushing = !watching && device?.pushWatches ? device : null;
  const token = () =>
    pushing?.remoteNotificationToken() ?? Promise.resolve(null);
  // o Agora no campus em segundo plano
  const campusPush =
    pushing && campusNow?.supported && campusPushServer
      ? new PushRegistration({
          server: campusPushServer,
          token,
          store: preferences,
          key: CAMPUS_PUSH_KEY,
        })
      : null;
  // o cutucão da verificação no portal, que o iOS adia
  const portalPush =
    pushing && background && portalPushServer
      ? new PushRegistration({
          server: portalPushServer,
          token,
          store: preferences,
          key: PORTAL_PUSH_KEY,
        })
      : null;
  const campusScope = campusPush
    ? mirrorBackgroundScope(identity, preferences, savedScope)
    : savedScope;
  const key = (owner: ActiveAccount, resource: CachedResource) =>
    academicKeys.resource(owner.scope, owner.period, resource);
  const cache: AcademicCachePort = {
    read<T>(owner: ActiveAccount, resource: CachedResource) {
      const state = queryClient.getQueryState<T>(key(owner, resource));
      return state?.data === undefined
        ? null
        : { data: state.data, updatedAt: state.dataUpdatedAt };
    },
    write<T>(owner: ActiveAccount, resource: CachedResource, data: T) {
      queryClient.setQueryData(key(owner, resource), data);
    },
    flush: flushCache,
  };
  const remote: RemoteSwitch = {
    disabled: () =>
      isFeatureDisabled(remoteStatus.getSnapshot().status, 'notifications'),
    subscribe: remoteStatus.subscribe,
  };
  /**
   * "Já fiz" lidos do aparelho e ainda não gravados: o aparelho os esquece ao
   * entregá-los, então ficam aqui (e fora do plano) até a gravação dar certo.
   */
  let pendingDone: { scope: string; ids: string[] } | null = null;
  const settings = new NotificationSettings({
    device,
    store: preferences,
    account,
    subscribeAccount: identity.subscribe,
    remote,
    schedule: owner => readSavedSchedule(queryClient, owner, rooms),
    reminderText,
    // a sala do dia vem da grade salva e as notas decidem o que não vale
    // mais (a PF de quem foi dispensado); sem elas, o aviso sai sem a sala
    evaluationReminders: async owner => {
      const pending = pendingDone?.scope === owner.scope ? pendingDone.ids : [];
      const list = await evaluations.read(owner.scope, owner.period);
      return buildEvaluationReminderPlan(
        list.filter(item => !pending.includes(item.id)),
        {
          now: new Date(),
          text: evaluationReminderText(
            readSavedSchedule(queryClient, owner, rooms)?.data ?? [],
          ),
          grades: gradesBySubject(
            cache.read<ClassGrade[]>(owner, 'grades')?.data ?? [],
          ),
        },
      );
    },
    companionReminders: companion
      ? async () => {
          await Promise.all([companion.load(), departures?.load()]);
          const current = departures?.getSnapshot();
          if (isFeatureDisabled(remoteStatus.getSnapshot().status, 'companion'))
            return { reminders: [] };
          return buildCompanionReminderPlan(
            companion.getSnapshot().filter(m => m.kind === 'home'),
            {
              departure:
                current && current.scope === account()?.scope
                  ? current.hint
                  : null,
              now: Date.now(),
              text: companionReminderText,
            },
          );
        }
      : undefined,
    // a leitura a cada 15 min (ou, no iPhone, o registro para o push) só
    // para quem já abriu o Agora no campus
    campusWatch:
      (watching || campusPush) && campusNow?.supported
        ? async () => {
            if (campusDisabled()) return false;
            await campusNow.load();
            return campusNow.getSnapshot().visited;
          }
        : undefined,
    campusFollowUntil: () => campusNow?.getSnapshot().trackingUntil ?? 0,
    campusBackground: campusPush ?? undefined,
    portalBackground: portalPush ?? undefined,
  });
  /**
   * "Já fiz" tocado nos avisos: o aparelho já parou os lembretes; aqui a
   * avaliação sai das próximas, na tela e no plano.
   */
  const consumeDone = async () => {
    const owner = account();
    if (!device || !owner) return;
    const read = await device.consumeDoneEvaluations().catch(() => []);
    // os de outra conta saíram com ela (o logout limpa o aparelho)
    const earlier = pendingDone?.scope === owner.scope ? pendingDone.ids : [];
    const ids = [...new Set([...earlier, ...read])];
    if (!ids.length) return;
    pendingDone = { scope: owner.scope, ids };
    const next = await evaluations
      .setDone(owner.scope, owner.period, ids, true)
      .catch(() => null);
    if (next && pendingDone?.scope === owner.scope) {
      const left = pendingDone.ids.filter(id => !ids.includes(id));
      pendingDone = left.length ? { scope: owner.scope, ids: left } : null;
    }
    if (next && account()?.scope === owner.scope) {
      queryClient.setQueryData(
        evaluationsQueryKey(owner.scope, owner.period),
        next,
      );
    }
    void settings.evaluationsChanged();
  };
  const portalCheck = background
    ? new PortalCheck({
        records,
        documents,
        cache,
        device: background,
        store: preferences,
        account,
        savedScope,
        remote,
        now: () => Date.now(),
        onRecorded: (scope, state) => settings.checkRecorded(scope, state),
      })
    : null;
  // a tarefa do aparelho de 15 em 15 minutos tem dois donos: "Avisar quando
  // voltar" e o aviso de vaga. Ela só para quando nenhum dos dois precisa
  const keepWatch =
    (needed: () => Promise<boolean> | undefined) => async (on: boolean) => {
      if (on || !(await needed())) await background?.setPortalReturnWatch(on);
    };
  const portalReturn: PortalReturnAlert | null = background
    ? new PortalReturnAlert({
        device: {
          ...background,
          setPortalReturnWatch: keepWatch(() => seats?.needsWatch()),
        },
        // no iPhone, o servidor avisa quando vê o portal de volta
        push:
          pushing && portalReturnServer
            ? { token, server: portalReturnServer }
            : null,
        store: preferences,
        account,
        savedScope,
        remote,
        probe: probePortal,
        now: () => Date.now(),
      })
    : null;
  // O aviso de vaga: o Android confere e avisa; o iPhone recebe por push do
  // servidor e só lê o portal quando é acordado
  const seats: ReturnType<typeof createSeatAlerts> | null =
    seatAlertsServer && background && (watching || pushing)
      ? createSeatAlerts({
          server: seatAlertsServer,
          records,
          queryClient,
          preferences,
          account,
          savedScope,
          requestPermission: () => settings.requestPermission(),
          token: pushing ? token : null,
          notify: watching ? content => watching.notify(content) : null,
          setWatch: keepWatch(() => portalReturn?.needsWatch()),
          disabled: () => {
            const { status } = remoteStatus.getSnapshot();
            return (
              isFeatureDisabled(status, 'seat-alerts') ||
              isFeatureDisabled(status, 'notifications')
            );
          },
        })
      : null;
  // Um aviso por pedido, pelo WorkManager no Android e pelo APNs no iPhone.
  const pushWatch =
    !watching && device?.pushWatches && companionWatchServer
      ? {
          token: () => device.remoteNotificationToken(),
          server: companionWatchServer,
        }
      : null;
  const watchDevice = watching ?? (pushWatch ? device : null);
  const companionWatch =
    watchDevice && departures
      ? new CompanionWatch({
          departures,
          device: watchDevice,
          push: pushWatch,
          store: preferences,
          account,
          savedScope,
          disabled: () =>
            isFeatureDisabled(remoteStatus.getSnapshot().status, 'companion'),
          now: () => Date.now(),
        })
      : null;

  // Agora no campus no celular: a mesma tarefa sem tela, sem o portal. No
  // iPhone, a rodada que o push silencioso abre, só com o "ainda está lá?"
  const campusDevice = watching ?? (campusPush ? device : null);
  const campusWatch =
    campusDevice && campusNow?.supported
      ? new CampusWatch({
          device: campusDevice,
          ownAlerts: !campusPush,
          store: preferences,
          savedScope: campusScope,
          allowed: async scope => {
            const saved = await preferences.read<unknown>(
              scope,
              PREFERENCES_KEY,
            );
            return normalizeNotificationPreferences(saved).campusAlerts;
          },
          disabled: () =>
            campusDisabled() ||
            isFeatureDisabled(
              remoteStatus.getSnapshot().status,
              'notifications',
            ),
          list: campus => campusNow.list(campus),
          messages: {
            ask: askNotification,
            confirmed: confirmedNotification,
            thanks: thanksNotification,
            level: levelNotification,
          },
          now: () => Date.now(),
        })
      : null;

  if (device) {
    // A grade salva mudou (tela, cache restaurado, verificação ou sala
    // anotada): os lembretes acompanham.
    onSavedScheduleChange(queryClient, account, rooms, () => {
      void settings.scheduleChanged();
    });
    // notas novas podem dispensar a PF: os lembretes dela saem
    onSavedResourceChange(queryClient, account, 'grades', () => {
      void settings.evaluationsChanged();
    });
    // a permissão e os alarmes exatos podem mudar nas configurações do sistema
    AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      void settings.refreshDevice();
      void consumeDone();
      void seats?.opened();
    });
    // Os avisos acompanham a formação e a saída do grupo.
    departures?.subscribe(() => {
      void settings.companionChanged();
    });
    companion?.subscribe(() => {
      void settings.companionChanged();
    });
    // a primeira visita ao Agora no campus liga a leitura a cada 15 min; o
    // aviso remoto pode desligá-la
    campusNow?.subscribe(() => {
      void settings.campusChanged();
    });
    remoteStatus.subscribe(() => {
      void settings.companionChanged();
      void settings.campusChanged();
    });
    // na abertura, assim que a conta é conhecida
    identity.subscribe(() => {
      void consumeDone();
    });
    void consumeDone();
    seats?.start(identity.subscribe);
  }
  settings.start();
  return {
    settings,
    portalCheck,
    portalReturn,
    companionWatch,
    campusWatch,
    /** O aviso de vaga nas telas; `null` onde o aparelho não consegue avisar. */
    seatAlerts: seats?.alerts ?? null,
    /** O aviso de vaga na tarefa sem tela. */
    seatWatch: seats?.watch ?? null,
    /** iPhone: o registro do aparelho para o push do Agora no campus. */
    campusPush,
    /** iPhone: o registro do aparelho para o cutucão da verificação no portal. */
    portalPush,
    consumeDone,
    // as boas notícias da verificação viram momento bom na abertura
    goodNews: new GoodNews({
      store: preferences,
      account,
      now: () => Date.now(),
    }),
  };
}
