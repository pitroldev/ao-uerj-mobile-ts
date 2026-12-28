import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPortalAnswer } from '@root/modules/connectivity/application/PortalMonitor';
import { PORTAL_RETURN_KEY } from '@root/modules/notifications/application/PortalReturnAlert';
import { bundledCampusMap } from '@root/adapters/outbound/campus-map';
import { CampusMap } from '@root/modules/campus-map/application/CampusMap';
import { createCredentialStore } from '@root/adapters/outbound/persistence/credential-store';
import { createPreferencesStore } from '@root/adapters/outbound/persistence/preferences';
import {
  createQueryAccountCache,
  longLivedCacheAge,
} from '@root/adapters/outbound/persistence/query-account-cache';
import { createSecureVault } from '@root/adapters/outbound/native/NativeSecureVault';
import { createVaultStorage } from '@root/adapters/outbound/persistence/vault-storage';
import { createSavedDocumentsStore } from '@root/adapters/outbound/persistence/saved-documents';
import { migrateLegacyStorage } from '@root/adapters/outbound/persistence/migrate-legacy';
import { NativeScheduleSharing } from '@root/adapters/outbound/native/NativeScheduleSharing';
import { NativeDocumentSharing } from '@root/adapters/outbound/native/NativeDocumentSharing';
import { createNativeDocumentPages } from '@root/adapters/outbound/native/NativeDocumentPages';
import { createLaunches } from '@root/adapters/outbound/native/NativeLaunches';
import { nativeAppearance } from '@root/adapters/outbound/native/NativeAppearance';
import { createAppKeyValueStore } from '@root/adapters/outbound/delivery/appStore';
import { createPrivateApiClient } from '@root/adapters/outbound/private-api';
import { createScheduleGeneratorAdapter } from '@root/adapters/outbound/schedule-generator';
import { IdentityController } from '@root/modules/identity/application/IdentityController';
import { Community } from '@root/modules/community/application/Community';
import {
  MURAL_READS_KEY,
  MuralReadRecords,
} from '@root/modules/community/application/MuralReadRecords';
import { SubmitErrorReport } from '@root/modules/support/application/SubmitErrorReport';
import { GeneratorRunLog } from '@root/modules/planning/application/GeneratorRunLog';
import { ThemePreferences } from '@root/modules/appearance/application/ThemePreferences';
import { version } from '../../../package.json';
import { createQueryClient } from '../queryClient';
import {
  errorMonitor,
  markDemoAccount,
  reportQueryError,
} from '../observability';
import type { Backend } from './backend/Backend';
import { createRealBackend } from './backend/createRealBackend';
import { loadDemoBackend } from './backend/loadDemoBackend';
import { switchBackend } from './backend/switchBackend';
import {
  CHECK_STATE_KEY,
  PREFERENCES_KEY,
} from '@root/modules/notifications/application/NotificationSettings';
import { GOOD_NEWS_SEEN_KEY } from '@root/modules/notifications/application/GoodNews';
import {
  ATTENDANCE_KEY,
  AttendanceRecords,
} from '@root/modules/attendance/application/AttendanceRecords';
import {
  EVALUATIONS_KEY,
  EvaluationRecords,
} from '@root/modules/evaluations/application/EvaluationRecords';
import {
  PREREQUISITES_KEY,
  PrerequisiteCatalog,
} from '@root/modules/graduation/application/PrerequisiteCatalog';
import {
  PLAN_PREFERENCES_KEY,
  PlanPreferencesStore,
} from '@root/modules/graduation/application/PlanPreferencesStore';
import { APP_INFO_VERSION_KEY } from '@features/AppInfoModal/info';
import {
  COMPANION_INVITE_KEY,
  COMPANION_NAME_KEY,
} from '@root/modules/companion/application/CompanionCalls';
import {
  DEPARTURE_KEY,
  Departures,
} from '@root/modules/companion/application/Departures';
import { COMPANION_WATCH_KEY } from '@root/modules/companion/application/CompanionWatch';
import { CLASS_CALENDAR_KEY } from '@root/modules/calendar/application/ClassCalendar';
import { HOME_LAYOUT_KEY } from '@root/modules/home/domain/homeLayout';
import { CAMPUS_KEY } from '@root/modules/campus/domain/campusChoice';
import { CAMPUS_STATE_KEY } from '@root/modules/campus-now/application/campusState';
import { IDEAS_STATE_KEY } from '@root/modules/ideas/application/Ideas';
import { ROOMS_KEY } from '@root/modules/rooms/application/roomsState';
import { SEAT_ALERTS_KEY } from '@root/modules/seat-alerts/application/seatState';
import { initializeIdentity } from './initializeIdentity';
import { createClassCalendar } from './createClassCalendar';
import { createDelivery } from './createDelivery';
import { createNotifications } from './createNotifications';
import { createPortalMonitor } from './createPortalMonitor';
import { forgetPreviousInstall } from './previousInstall';
import { createCompanion } from './createCompanion';
import { createCampusNow } from './createCampusNow';
import { createIdeas } from './createIdeas';
import { createRooms } from './createRooms';
import { createStudentSession, followIdentity } from './createStudentSession';
import { createWidget } from './createWidget';

/** Preferências da conta que o logout apaga junto com o cache. */
const ACCOUNT_PREFERENCES = [
  'elective-credits',
  PREFERENCES_KEY,
  CHECK_STATE_KEY,
  GOOD_NEWS_SEEN_KEY,
  ATTENDANCE_KEY,
  EVALUATIONS_KEY,
  CLASS_CALENDAR_KEY,
  PREREQUISITES_KEY,
  PLAN_PREFERENCES_KEY,
  APP_INFO_VERSION_KEY,
  PORTAL_RETURN_KEY,
  COMPANION_NAME_KEY,
  COMPANION_WATCH_KEY,
  DEPARTURE_KEY,
  COMPANION_INVITE_KEY,
  HOME_LAYOUT_KEY,
  CAMPUS_KEY,
  CAMPUS_STATE_KEY,
  IDEAS_STATE_KEY,
  SEAT_ALERTS_KEY,
  ROOMS_KEY,
  MURAL_READS_KEY,
] as const;

function createScope() {
  return `account-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

export function createAppServices() {
  const queryClient = createQueryClient(reportQueryError);
  const credentials = createCredentialStore();
  const preferences = createPreferencesStore(AsyncStorage);
  // cache cifrado no cofre (Android e iOS), com o essencial valendo o
  // período; sem o cofre, o cache segue no AsyncStorage por 7 dias
  const vault = createSecureVault();
  const savedDocuments = vault ? createSavedDocumentsStore(vault) : null;
  const cache = createQueryAccountCache(
    queryClient,
    vault ? createVaultStorage(vault, AsyncStorage) : AsyncStorage,
    async scope => {
      await Promise.all([
        ...ACCOUNT_PREFERENCES.map(key => preferences.remove(scope, key)),
        savedDocuments?.clear(scope),
      ]);
    },
    vault ? { maxAge: longLivedCacheAge } : {},
  );
  // a disponibilidade do Aluno Online pergunta ao backend da vez (a conta
  // de demonstração não usa o portal); só pergunta depois de aberto
  const portalMonitor = createPortalMonitor({
    probe: () => backend.portalProbe.status(),
    shared: { read: options => backend.portalStatus.read(options) },
  });
  // o portal e o nosso servidor, de verdade ou os da conta de demonstração:
  // daqui para baixo, ninguém sabe qual
  const backend: Backend = switchBackend(
    createRealBackend({
      credentials,
      monitor: portalMonitor,
      client: createPrivateApiClient(),
      session: () => studentSession,
    }),
    {
      savedCredentials: async () =>
        (await credentials.read())?.credentials ?? null,
      loadDemo: loadDemoBackend,
    },
  );
  // a sessão de aluno no servidor, no cofre: a matrícula e o nome da conta
  // logada, atestados pela Play (no iPhone, pelo App Attest); o logout a
  // encerra
  const studentSession = createStudentSession({
    vault,
    api: backend.studentSessionApi,
    account: () => identity.getSnapshot().account,
  });
  const identity = new IdentityController({
    credentials,
    authentication: backend.authentication,
    accountData: cache.lifecycle,
    createScope,
  });
  const currentAccount = () => identity.getSnapshot().account;
  identity.subscribe(() => markDemoAccount(Boolean(currentAccount()?.demo)));
  let startup: Promise<string | null> | null = null;
  const delivery = createDelivery({
    appVersion: version,
    preferences,
    identity,
  });
  const evaluations = new EvaluationRecords(preferences);
  // encontros de minutos entre alunos, com as chaves de membro no cofre
  const companion = createCompanion({
    server: backend.companion,
    session: studentSession,
    vault,
  });
  const departures = new Departures({
    server: backend.departures,
    preferences,
    account: currentAccount,
    now: () => Date.now(),
  });
  // avisos dos alunos sobre o campus, com a sessão de aluno
  const campusNow = createCampusNow({
    server: backend.campus,
    session: studentSession,
    preferences,
    account: currentAccount,
  });
  // as sugestões que viram issue no GitHub, com a sessão de aluno
  const ideas = createIdeas({
    server: backend.ideas,
    session: studentSession,
    preferences,
    account: currentAccount,
    appVersion: version,
  });
  // as salas que o aluno anotou e as da turma: as telas, os lembretes, o
  // widget e o calendário mostram a grade com elas
  const rooms = createRooms({
    server: backend.rooms,
    session: studentSession,
    preferences,
    identity,
    remoteStatus: delivery.status,
  });
  // no logout, sai dos grupos (e tira do servidor o "Me avise", os avisos de
  // vaga e o aparelho do push do campus) e só então encerra a sessão
  followIdentity(studentSession, identity, {
    beforeClear: async () => {
      await Promise.all([
        departures.clear(),
        companion.clear(),
        notifications.companionWatch?.signOut(),
        notifications.campusPush?.signOut(),
        notifications.portalPush?.signOut(),
        notifications.portalReturn?.signOut(),
        notifications.seatAlerts?.signOut(),
      ]);
    },
  });
  const notifications = createNotifications({
    queryClient,
    identity,
    preferences,
    records: backend.records,
    evaluations,
    documents: backend.documents,
    remoteStatus: delivery.status,
    rooms,
    flushCache: cache.flush,
    savedScope: async () => (await credentials.read())?.account.scope ?? null,
    probePortal: async () => isPortalAnswer(await backend.portalProbe.status()),
    companion,
    departures,
    campusNow,
    companionWatchServer: backend.companionWatch,
    campusPushServer: backend.campusPush,
    portalReturnServer: backend.portalReturn,
    portalPushServer: backend.portalPush,
    // o servidor só aceita quem entra como aluno (Play ou App Attest)
    seatAlertsServer: studentSession.supported ? backend.seatAlerts : null,
  });
  return {
    campusMap: new CampusMap(bundledCampusMap),
    queryClient,
    identity,
    // disponibilidade do Aluno Online: queda, lentidão e nova tentativa
    portalMonitor,
    preferences,
    community: new Community({
      messageBoard: backend.messageBoard,
      teacherDirectory: backend.teacherDirectory,
      currentAccount,
    }),
    // até onde o aluno leu cada conversa do mural, só no aparelho
    muralReads: new MuralReadRecords(preferences),
    support: new SubmitErrorReport(
      backend.errorReporter,
      {
        appVersion: version,
        parserVersion: '3',
        // com OTA, a mesma versão roda códigos diferentes: o id diz qual
        updateId: delivery.runningUpdate?.id,
      },
      currentAccount,
      errorMonitor,
      backend.portalPages,
    ),
    scheduleGenerator: createScheduleGeneratorAdapter(
      undefined,
      studentSession,
    ),
    // a última tentativa no gerador, em contagens, para o relato da tela
    generatorRuns: new GeneratorRunLog(),
    academicRecords: backend.records,
    scheduleSharing: new NativeScheduleSharing(),
    documents: backend.documents,
    documentSharing: new NativeDocumentSharing(),
    // o leitor de PDF do app; sem o módulo nativo, o PDF abre em outro app
    documentPages: createNativeDocumentPages(),
    // PDFs que o aluno guardou para usar sem o portal (no cofre)
    savedDocuments,
    delivery,
    notifications,
    studentSession,
    companion,
    departures,
    campusNow,
    ideas,
    rooms,
    // faltas marcadas pelo aluno, só no aparelho (o logout apaga)
    attendance: new AttendanceRecords(preferences),
    // datas de provas e trabalhos anotadas, também só no aparelho
    evaluations,
    // plano até a formatura: pré-requisitos lidos e as escolhas do aluno
    graduation: {
      prerequisites: new PrerequisiteCatalog(preferences),
      preferences: new PlanPreferencesStore(preferences),
    },
    // aviso tocado, atalho do ícone ou widget: a tela que o app abre
    launches: createLaunches(),
    widget: createWidget({ queryClient, identity, rooms }),
    // as aulas no calendário do celular, se o aluno pôs (o logout as tira)
    classCalendar: createClassCalendar({
      queryClient,
      identity,
      preferences,
      remoteStatus: delivery.status,
      rooms,
    }),
    // App-wide: the theme survives logout.
    appearance: new ThemePreferences({
      store: createAppKeyValueStore(preferences),
      native: nativeAppearance,
    }),
    flushCache: cache.flush,
    initialize() {
      startup ??= initializeIdentity(async () => {
        // iOS: a conta salva no Keychain antes de uma desinstalação não volta
        await forgetPreviousInstall(AsyncStorage, credentials);
        await migrateLegacyStorage(
          AsyncStorage,
          credentials,
          preferences,
          createScope,
        );
      }, identity);
      return startup;
    },
  };
}

export type AppServices = ReturnType<typeof createAppServices>;
