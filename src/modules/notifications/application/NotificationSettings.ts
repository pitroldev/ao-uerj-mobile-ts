import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import type { CompanionReminderPlan } from '@root/modules/companion/domain/reminders';
import type { EvaluationReminderPlan } from '@root/modules/evaluations/domain/reminders';
import {
  buildReminderPlan,
  nextReminder,
  type ClassReminder,
  type ReminderPlan,
  type ReminderText,
} from '../domain/classReminders';
import {
  CHECK_INTERVAL_HOURS,
  EMPTY_CHECK_STATE,
  isQuietTime,
  normalizeCheckState,
  type CheckState,
} from '../domain/checkState';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeNotificationPreferences,
  usesPortalChecks,
  type NotificationPreferences,
} from '../domain/preferences';
import type {
  ActiveAccount,
  NotificationDevicePort,
  NotificationStore,
  PermissionState,
  RemoteSwitch,
} from './ports';

export const PREFERENCES_KEY = 'notifications';
export const CHECK_STATE_KEY = 'notifications-check';

export type NotificationsSnapshot = {
  /** O aparelho tem os recursos (o módulo nativo existe). */
  supported: boolean;
  /**
   * Há verificação no portal em segundo plano: WorkManager no Android e
   * BGTaskScheduler no iPhone, quando o iOS deixar.
   */
  backgroundChecks: boolean;
  /**
   * Há as leituras a cada 15 minutos (o "ainda está lá?" do Agora no
   * campus): só no Android.
   */
  frequentWatches: boolean;
  /**
   * O Agora no campus avisa com o app fechado: no Android, pelas leituras a
   * cada 15 minutos; no iPhone, por push do servidor, quando ele diz que
   * manda (até a primeira resposta, não).
   */
  campusInBackground: boolean;
  /** Preferências da conta ativa já lidas. */
  ready: boolean;
  preferences: NotificationPreferences;
  /** `null` antes da primeira consulta ao sistema. */
  permission: PermissionState | null;
  /** Lembrete no horário exato; `null` antes da consulta. */
  exactAlarms: boolean | null;
  /** Desligado pelo aviso remoto. */
  remoteDisabled: boolean;
  check: CheckState;
};

/** Resultado de uma escolha que pede permissão ao sistema. */
export type UpdateResult = 'saved' | PermissionState;

/**
 * Onde chega o resultado de um pedido ou alerta do Agora no campus: num aviso
 * do celular ou só no app, porque falta a permissão do sistema (`denied`),
 * porque o aluno desligou os avisos do campus (`off`) ou porque este aparelho,
 * o servidor ou a hora não permitem (`app`).
 */
export type CampusDelivery = 'notification' | 'denied' | 'off' | 'app';

/** O Agora no campus avisa com o app fechado: o aparelho consegue, e o aluno deixou. */
export const campusNotifies = ({
  ready,
  campusInBackground,
  permission,
  remoteDisabled,
  preferences,
}: NotificationsSnapshot): boolean =>
  ready &&
  campusInBackground &&
  permission === 'granted' &&
  !remoteDisabled &&
  preferences.campusAlerts;

type Dependencies = {
  /** `null` onde não há o módulo nativo: tudo fica inerte. */
  device: NotificationDevicePort | null;
  store: NotificationStore;
  /** `undefined` enquanto a identidade é restaurada; `null` sem conta. */
  account: () => ActiveAccount | null | undefined;
  subscribeAccount: (listener: () => void) => () => void;
  remote: RemoteSwitch;
  /** Grade salva da conta (a mesma do Início), com a hora da leitura. */
  schedule: (
    account: ActiveAccount,
  ) => { data: AttendedClassesSchedule[]; updatedAt: number } | null;
  reminderText: (item: AttendedClassesSchedule) => ReminderText;
  /**
   * Lembretes das avaliações anotadas na conta (só no aparelho). Sem ela,
   * os lembretes de avaliações ficam de fora.
   */
  evaluationReminders?: (
    account: ActiveAccount,
  ) => Promise<EvaluationReminderPlan>;
  /**
   * Os avisos das chamadas da Companhia agora em que o aluno está (10 min
   * antes e o "Chegou bem?"). Sem ela, ficam de fora.
   */
  companionReminders?: () => Promise<CompanionReminderPlan>;
  /**
   * O aluno usa o Agora no campus neste aparelho (a sessão de aluno, a tela
   * aberta uma vez, sem desligamento remoto). Sem ela, a leitura a cada 15
   * minutos fica desligada.
   */
  campusWatch?: () => Promise<boolean>;
  /** Fim do último alerta temporário ativo no Android. */
  campusFollowUntil?: () => number;
  /**
   * iPhone: o Agora no campus em segundo plano é o registro no servidor,
   * para o push, no lugar da tarefa do Android (`setCampusWatch`).
   * `available` diz se o servidor manda push.
   */
  campusBackground?: {
    available(): Promise<boolean>;
    apply(enabled: boolean): Promise<void>;
  };
  /**
   * iPhone: o registro para o cutucão do servidor (um push silencioso a cada
   * 4 horas), que acompanha a verificação no portal ligada.
   */
  portalBackground?: { apply(enabled: boolean): Promise<void> };
};

/**
 * O que deve estar agendado no aparelho. `plan` `undefined`: a grade salva
 * não está disponível, e o plano que já está no aparelho continua.
 */
type Desired = { plan: ReminderPlan | null | undefined; portal: boolean };

const ENABLING_KEYS = [
  'classReminders',
  'evaluationReminders',
  'grades',
  'rid',
  'documents',
] as const;

/**
 * Preferências de aviso da conta ativa e o que fica agendado no aparelho:
 * lembretes de aula (grade salva), lembretes das avaliações anotadas e
 * verificação periódica no portal. Só
 * agenda com conta, permissão do sistema e sem desligamento remoto; o logout,
 * a troca de conta e a permissão retirada cancelam tudo.
 */
export class NotificationSettings {
  private snapshot: NotificationsSnapshot;
  private listeners = new Set<() => void>();
  private scope: string | null = null;
  /** A conta já foi conhecida uma vez (com ou sem login). */
  private settled = false;
  private generation = 0;
  private started = false;
  /** O que já está no aparelho neste runtime (`null`: ainda não enviado). */
  private appliedPlan: string | null = null;
  private appliedEvaluations: string | null = null;
  private appliedCompanion: string | null = null;
  private appliedPortal: boolean | null = null;
  private appliedCampus: boolean | null = null;
  private appliedUntil = 0;
  /** iPhone: a pergunta sobre o push desta conta, feita ou em andamento. */
  private campusAsked: { scope: string; answer: Promise<void> } | null = null;
  private appliedPortalPush: boolean | null = null;
  private applying: Promise<void> = Promise.resolve();
  /** As escolhas são salvas uma de cada vez: a segunda parte da primeira. */
  private updating: Promise<unknown> = Promise.resolve();
  /** A leitura das preferências falhou: a volta ao app tenta de novo. */
  private loadFailed = false;

  constructor(private readonly dependencies: Dependencies) {
    this.snapshot = {
      supported: dependencies.device !== null,
      backgroundChecks: dependencies.device?.backgroundChecks ?? false,
      frequentWatches: dependencies.device?.frequentWatches ?? false,
      campusInBackground:
        !dependencies.campusBackground &&
        (dependencies.device?.frequentWatches ?? false),
      ready: false,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      permission: null,
      exactAlarms: null,
      remoteDisabled: dependencies.remote.disabled(),
      check: EMPTY_CHECK_STATE,
    };
  }

  getSnapshot = (): NotificationsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(patch: Partial<NotificationsSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach(listener => listener());
  }

  /** Acompanha a conta e o desligamento remoto. Idempotente. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.dependencies.subscribeAccount(() => {
      void this.accountChanged();
    });
    this.dependencies.remote.subscribe(() => {
      const remoteDisabled = this.dependencies.remote.disabled();
      if (remoteDisabled === this.snapshot.remoteDisabled) return;
      this.publish({ remoteDisabled });
      void this.apply();
    });
    if (this.snapshot.remoteDisabled) void this.apply();
    void this.accountChanged();
  }

  private async accountChanged() {
    const account = this.dependencies.account();
    // Na abertura a conta ainda é desconhecida: nada é cancelado até saber.
    if (account === undefined) return;
    const scope = account?.scope ?? null;
    if (scope === this.scope && (scope !== null || this.settled)) return;
    const previous = this.scope;
    const first = !this.settled;
    this.settled = true;
    this.scope = scope;
    const generation = ++this.generation;
    // logout, troca de conta ou conta recusada na restauração (num runtime
    // novo não há conta anterior): os avisos e os lembretes saem do aparelho,
    // antes do plano da conta nova
    if (previous !== null || (first && scope === null)) this.clearDevice();
    this.publish({
      ready: false,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      check: EMPTY_CHECK_STATE,
    });
    if (!scope) {
      await this.apply();
      return;
    }
    await this.load(scope, generation);
  }

  /**
   * Tira os avisos da barra; o aparelho também cancela os lembretes, então o
   * plano da próxima conta vai de novo mesmo que seja igual ao anterior.
   */
  private clearDevice() {
    const { device } = this.dependencies;
    if (!device) return;
    this.appliedPlan = null;
    this.appliedEvaluations = null;
    this.appliedCompanion = null;
    void device.clearPosted().catch(() => undefined);
  }

  /**
   * Lê as escolhas da conta. Se a leitura falha, a tela segue sem `ready` e o
   * aparelho fica como estava: tratar a falha como "tudo desligado"
   * cancelaria os lembretes e a próxima escolha apagaria as outras.
   */
  private async load(scope: string, generation: number) {
    const { store } = this.dependencies;
    this.loadFailed = false;
    let preferences: unknown;
    try {
      preferences = await store.read<unknown>(scope, PREFERENCES_KEY);
    } catch {
      if (generation === this.generation) this.loadFailed = true;
      return;
    }
    const check = await store
      .read<unknown>(scope, CHECK_STATE_KEY)
      .catch(() => null);
    if (generation !== this.generation) return;
    this.publish({
      ready: true,
      preferences: normalizeNotificationPreferences(preferences),
      check: normalizeCheckState(check),
    });
    await this.refreshDevice();
  }

  /** Relê permissão e alarmes exatos (o aluno pode mudar nas configurações). */
  async refreshDevice(): Promise<void> {
    const { device } = this.dependencies;
    if (!device) return;
    if (this.scope && this.loadFailed) {
      await this.load(this.scope, this.generation);
      return;
    }
    const [reported, exactAlarms] = await Promise.all([
      device.permission().catch(() => 'denied' as const),
      device.exactAlarmsAllowed().catch(() => false),
    ]);
    // o sistema só informa se os avisos estão liberados: a recusa definitiva
    // vista no diálogo vale até o aluno liberar nas configurações
    const permission =
      reported === 'denied' && this.snapshot.permission === 'blocked'
        ? 'blocked'
        : reported;
    if (
      permission !== this.snapshot.permission ||
      exactAlarms !== this.snapshot.exactAlarms
    )
      this.publish({ permission, exactAlarms });
    await this.campusAvailability();
    await this.apply();
  }

  /**
   * iPhone: pergunta ao servidor se ele manda push, com a conta (a pergunta
   * leva a sessão de aluno), só de quem já usou o Agora no campus e uma vez
   * por conta a cada abertura do app. Sem rede, fica para a próxima volta ao
   * app ou o próximo pedido.
   */
  private async campusAvailability(): Promise<void> {
    const { campusBackground, campusWatch } = this.dependencies;
    const scope = this.scope;
    if (
      !campusBackground ||
      !campusWatch ||
      !scope ||
      this.snapshot.campusInBackground
    )
      return;
    if (this.campusAsked?.scope !== scope) {
      if (!(await campusWatch().catch(() => false))) return;
      // o pedido do aluno e a mudança que ele causa chegam juntos: uma
      // pergunta só, e os dois esperam a mesma resposta
      if (this.campusAsked?.scope !== scope)
        this.campusAsked = {
          scope,
          answer: this.askCampusPush(scope, campusBackground),
        };
    }
    await this.campusAsked.answer;
  }

  private async askCampusPush(
    scope: string,
    server: { available(): Promise<boolean> },
  ): Promise<void> {
    try {
      const available = await server.available();
      if (available && scope === this.scope)
        this.publish({ campusInBackground: true });
    } catch {
      if (this.campusAsked?.scope === scope) this.campusAsked = null;
    }
  }

  /**
   * Salva a escolha. Ligar um aviso sem a permissão do sistema pede a
   * permissão antes; recusada, nada muda e o resultado diz por quê. Escolhas
   * feitas em sequência rápida são salvas uma de cada vez, sem que a segunda
   * desfaça a primeira. Uma escolha que depende do valor atual (os padrões das
   * avaliações) vem como função: ela recebe as preferências já salvas pelas
   * escolhas anteriores, não as da tela.
   */
  update(
    change:
      | Partial<NotificationPreferences>
      | ((
          current: NotificationPreferences,
        ) => Partial<NotificationPreferences>),
  ): Promise<UpdateResult> {
    const task = this.updating.then(() =>
      this.save(
        typeof change === 'function'
          ? change(this.snapshot.preferences)
          : change,
      ),
    );
    this.updating = task.catch(() => undefined);
    return task;
  }

  private async save(
    patch: Partial<NotificationPreferences>,
  ): Promise<UpdateResult> {
    const scope = this.scope;
    if (!scope || !this.snapshot.ready) return 'denied';
    const enabling = ENABLING_KEYS.some(
      key => patch[key] === true && !this.snapshot.preferences[key],
    );
    if (enabling && this.snapshot.permission !== 'granted') {
      const permission = await this.requestPermission();
      if (permission !== 'granted') return permission;
    }
    if (scope !== this.scope) return 'denied';
    // parte do estado mais recente: outra escolha pode ter sido salva durante
    // o pedido de permissão
    const next = normalizeNotificationPreferences({
      ...this.snapshot.preferences,
      ...patch,
    });
    await this.dependencies.store.write(scope, PREFERENCES_KEY, next);
    if (scope !== this.scope) return 'denied';
    this.publish({ preferences: next });
    await this.apply();
    return 'saved';
  }

  /** Convite do Início: responde uma vez (ativar ou "agora não"). */
  async answerPrompt(enable: boolean): Promise<UpdateResult> {
    const result = await this.update({ promptAnswered: true });
    if (!enable || result !== 'saved') return result;
    return this.update({ classReminders: true });
  }

  async requestPermission(): Promise<PermissionState> {
    const { device } = this.dependencies;
    if (!device) return 'blocked';
    const permission = await device
      .requestPermission()
      .catch(() => 'denied' as const);
    this.publish({ permission });
    await this.apply();
    return permission;
  }

  /**
   * O aluno acabou de pedir uma atualização ou de ligar um alerta no Agora no
   * campus (`at`: a hora do pedido): a hora de pedir a permissão do sistema,
   * se ela falta. Diz onde o resultado chega, para o app só prometer o aviso
   * que vai mesmo aparecer. Os avisos do campus que o aluno desligou seguem
   * desligados, e das 22h às 7h o celular não avisa.
   */
  async allowCampusAlerts(at: number): Promise<CampusDelivery> {
    if (isQuietTime(at)) return 'app';
    await this.campusAvailability();
    const {
      ready,
      remoteDisabled,
      campusInBackground,
      preferences,
      permission,
    } = this.snapshot;
    if (!ready || remoteDisabled || !campusInBackground) return 'app';
    if (!preferences.campusAlerts) return 'off';
    if (
      permission !== 'granted' &&
      (await this.requestPermission()) !== 'granted'
    )
      return 'denied';
    // no iPhone, o registro no servidor pode ter falhado antes: tenta de novo
    await this.apply();
    return this.appliedCampus ? 'notification' : 'app';
  }

  openSettings(): Promise<void> {
    return this.dependencies.device?.openSettings() ?? Promise.resolve();
  }

  openExactAlarmSettings(): Promise<void> {
    return (
      this.dependencies.device?.openExactAlarmSettings() ?? Promise.resolve()
    );
  }

  /** A grade salva mudou (app ou verificação): refaz os lembretes. */
  scheduleChanged(): Promise<void> {
    return this.apply();
  }

  /** O aluno anotou, mudou ou excluiu uma avaliação: refaz os lembretes dela. */
  evaluationsChanged(): Promise<void> {
    return this.apply();
  }

  /** Entrou, saiu ou abriu uma chamada da Companhia agora: refaz os avisos. */
  companionChanged(): Promise<void> {
    return this.apply();
  }

  /**
   * O aluno usou o Agora no campus (ou o aviso remoto mudou): refaz a leitura.
   * No iPhone, o primeiro uso já registra o aparelho para o push, sem esperar
   * a próxima abertura do app.
   */
  async campusChanged(): Promise<void> {
    await this.campusAvailability();
    await this.apply();
  }

  /** A verificação em segundo plano registrou um resultado. */
  checkRecorded(scope: string, check: CheckState) {
    if (scope === this.scope) this.publish({ check });
  }

  /**
   * O próximo lembrete de aula como ele chega, ligado ou não: a tela de
   * Notificações mostra o aviso antes de o aluno escolher. `null` sem a grade
   * salva.
   */
  nextClassReminder(now: Date): ClassReminder | null {
    const account = this.dependencies.account();
    const plan = account ? this.classPlan(account) : null;
    return plan ? nextReminder(plan.reminders, now) : null;
  }

  private classPlan(account: ActiveAccount): ReminderPlan | null {
    const schedule = this.dependencies.schedule(account);
    return (
      schedule &&
      buildReminderPlan(schedule.data, {
        leadMinutes: this.snapshot.preferences.reminderLead,
        fetchedAt: schedule.updatedAt,
        text: this.dependencies.reminderText,
      })
    );
  }

  private desired(account: ActiveAccount | null): Desired {
    const { permission, remoteDisabled, preferences, backgroundChecks } =
      this.snapshot;
    if (!account || permission !== 'granted' || remoteDisabled)
      return { plan: null, portal: false };
    const portal = backgroundChecks && usesPortalChecks(preferences);
    if (!preferences.classReminders) return { plan: null, portal };
    // sem a grade salva (o cache em disco dura menos que os lembretes, ou o
    // app abriu sem rede), os lembretes agendados seguem até a validade deles
    return { plan: this.classPlan(account) ?? undefined, portal };
  }

  /**
   * Os lembretes das avaliações anotadas. `undefined`: não há como saber (a
   * leitura falhou ou o app não monta o plano), e o que já está no aparelho
   * continua.
   */
  private async evaluationPlan(
    account: ActiveAccount | null,
  ): Promise<EvaluationReminderPlan | null | undefined> {
    const build = this.dependencies.evaluationReminders;
    if (!build) return undefined;
    const { permission, remoteDisabled, preferences } = this.snapshot;
    if (
      !account ||
      permission !== 'granted' ||
      remoteDisabled ||
      !preferences.evaluationReminders
    )
      return null;
    return build(account).catch(() => undefined);
  }

  /** Os avisos da Companhia agora; `undefined` como nas avaliações. */
  private async companionPlan(
    account: ActiveAccount | null,
  ): Promise<CompanionReminderPlan | null | undefined> {
    const build = this.dependencies.companionReminders;
    if (!build) return undefined;
    const { permission, remoteDisabled, preferences } = this.snapshot;
    if (
      !account ||
      permission !== 'granted' ||
      remoteDisabled ||
      !preferences.companionReminders
    )
      return null;
    return build().catch(() => undefined);
  }

  /**
   * O Agora no campus em segundo plano: a leitura a cada 15 minutos no
   * Android, o registro para o push no iPhone.
   */
  private async campusDesired(account: ActiveAccount | null): Promise<boolean> {
    const watch = this.dependencies.campusWatch;
    if (!watch || !account || !campusNotifies(this.snapshot)) return false;
    return watch().catch(() => false);
  }

  /**
   * Leva o estado desejado ao aparelho, em fila e só quando muda. Enquanto a
   * conta, as preferências ou a permissão não são conhecidas, mantém o que já
   * estava agendado (a abertura do app não reinicia nada). O desligamento
   * remoto não espera: cancelar não depende da conta, e a tarefa sem tela
   * termina sem restaurá-la.
   */
  private apply(): Promise<void> {
    const { device } = this.dependencies;
    if (!device) return Promise.resolve();
    const task = this.applying.then(async () => {
      const account = this.dependencies.account();
      if (!this.snapshot.remoteDisabled) {
        if (account === undefined || !this.settled) return;
        if (
          account &&
          (account.scope !== this.scope ||
            !this.snapshot.ready ||
            this.snapshot.permission === null)
        )
          return;
      }
      const desired = this.desired(account ?? null);
      // cada parte só vai ao aparelho quando muda; uma falha tenta de novo
      // na próxima mudança
      if (desired.plan !== undefined) {
        const plan = JSON.stringify(desired.plan);
        if (plan !== this.appliedPlan) {
          this.appliedPlan = plan;
          await device.setClassReminders(desired.plan).catch(() => {
            this.appliedPlan = null;
          });
        }
      }
      const generation = this.generation;
      const evaluations = await this.evaluationPlan(account ?? null);
      // a leitura das avaliações é do disco: um logout ou troca de conta no
      // meio já limpou o aparelho, e o plano da conta anterior não volta
      if (evaluations !== undefined && generation === this.generation) {
        const plan = JSON.stringify(evaluations);
        if (plan !== this.appliedEvaluations) {
          this.appliedEvaluations = plan;
          await device.setEvaluationReminders(evaluations).catch(() => {
            this.appliedEvaluations = null;
          });
        }
      }
      const companion = await this.companionPlan(account ?? null);
      if (companion !== undefined && generation === this.generation) {
        const plan = JSON.stringify(companion);
        if (plan !== this.appliedCompanion) {
          this.appliedCompanion = plan;
          await device.setCompanionReminders(companion).catch(() => {
            this.appliedCompanion = null;
          });
        }
      }
      // sem o Agora no campus neste app (iPhone, testes), a tarefa nem existe
      const campus = this.dependencies.campusWatch
        ? await this.campusDesired(account ?? null)
        : null;
      const until =
        campus && !this.dependencies.campusBackground
          ? (this.dependencies.campusFollowUntil?.() ?? 0)
          : 0;
      if (
        campus !== null &&
        (campus !== this.appliedCampus || until !== this.appliedUntil) &&
        generation === this.generation
      ) {
        this.appliedCampus = campus;
        this.appliedUntil = until;
        const background = this.dependencies.campusBackground;
        await (
          background
            ? background.apply(campus)
            : until
              ? device.setCampusWatch(campus, until)
              : device.setCampusWatch(campus)
        ).catch(() => {
          this.appliedCampus = null;
        });
      }
      if (desired.portal !== this.appliedPortal) {
        this.appliedPortal = desired.portal;
        await device
          .setPortalCheck(desired.portal, CHECK_INTERVAL_HOURS)
          .catch(() => {
            this.appliedPortal = null;
          });
      }
      // iPhone: o cutucão do servidor acompanha a verificação
      const nudge = this.dependencies.portalBackground;
      if (nudge && desired.portal !== this.appliedPortalPush) {
        this.appliedPortalPush = desired.portal;
        await nudge.apply(desired.portal).catch(() => {
          this.appliedPortalPush = null;
        });
      }
    });
    this.applying = task.catch(() => undefined);
    return task;
  }
}
