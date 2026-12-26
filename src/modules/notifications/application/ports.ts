import type { CompanionReminderPlan } from '@root/modules/companion/domain/reminders';
import type { EvaluationReminderPlan } from '@root/modules/evaluations/domain/reminders';
import type { ReminderPlan } from '../domain/classReminders';
import type { NotificationContent } from '../domain/messages';

/**
 * `blocked`: o aluno recusou de vez (ou desligou no sistema); só as
 * configurações do sistema liberam de novo.
 */
export type PermissionState = 'granted' | 'denied' | 'blocked';

/**
 * "Avisar quando voltar" no iPhone (pitrol.dev/aouerj/v2/portal/return-alert),
 * com a sessão de aluno: o servidor já testa o portal a cada pouco e manda um
 * push quando o vê de volta, sem esperar o iOS acordar o app. `available`:
 * o servidor manda push e acompanha o portal. Recusas e falhas, como
 * `AppError`.
 */
export interface PortalReturnServerPort {
  status(): Promise<{ available: boolean; requested: boolean }>;
  request(token: string): Promise<void>;
  cancel(): Promise<void>;
}

/**
 * O registro de um aparelho para um push do servidor (o cutucão da
 * verificação no portal, o Agora no campus), com a sessão de aluno.
 * `push_unavailable` chega como `AppError('SERVICE_UNAVAILABLE')`.
 */
export interface PushRegistrationServerPort {
  status(): Promise<{ available: boolean; registered: boolean }>;
  register(token: string): Promise<void>;
  unregister(): Promise<void>;
}

/** Recursos do aparelho para avisos (módulo nativo do Android e do iOS). */
export interface NotificationDevicePort {
  /**
   * Roda as tarefas sem tela no portal (verificação periódica e "Avisar
   * quando voltar"): o WorkManager no Android e o BGTaskScheduler no iPhone,
   * quando o iOS deixar (pode levar horas).
   */
  readonly backgroundChecks: boolean;
  /**
   * As leituras a cada 15 minutos da Companhia agora e do Agora no campus:
   * só no Android. O iPhone não acorda o app com essa frequência.
   */
  readonly frequentWatches: boolean;
  /**
   * O iPhone recebe o aviso de grupo formado pelo servidor. O Android
   * consulta o próprio pedido com o WorkManager.
   */
  readonly pushWatches: boolean;
  /** O token de push do aparelho (iPhone); `null` sem ele. */
  remoteNotificationToken(): Promise<string | null>;
  permission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  openSettings(): Promise<void>;
  /** Lembretes no horário exato ("Alarmes e lembretes"). */
  exactAlarmsAllowed(): Promise<boolean>;
  openExactAlarmSettings(): Promise<void>;
  /** Substitui os lembretes de aula; `null` cancela todos. */
  setClassReminders(plan: ReminderPlan | null): Promise<void>;
  /** Substitui os lembretes das avaliações anotadas; `null` cancela todos. */
  setEvaluationReminders(plan: EvaluationReminderPlan | null): Promise<void>;
  /** Substitui os avisos da Companhia agora; `null` cancela todos. */
  setCompanionReminders(plan: CompanionReminderPlan | null): Promise<void>;
  /**
   * Avaliações marcadas com "Já fiz" no aviso desde a última leitura (o
   * aparelho já parou os lembretes delas); lidas uma vez.
   */
  consumeDoneEvaluations(): Promise<string[]>;
  /**
   * Liga ou desliga a verificação periódica no portal (WorkManager; no
   * iPhone, o intervalo é o mínimo).
   */
  setPortalCheck(enabled: boolean, intervalHours: number): Promise<void>;
  /** Liga ou desliga o teste do portal a cada 15 min ("Avisar quando voltar"). */
  setPortalReturnWatch(enabled: boolean): Promise<void>;
  /** No Android, programa também a leitura no fechamento dos pedidos. */
  setCompanionWatch(enabled: boolean, closesAt?: number): Promise<void>;
  /**
   * Liga ou desliga a leitura do Agora no campus a cada 15 min (o "ainda
   * está lá?" perto das aulas e o que acontece com os avisos do aluno).
   */
  setCampusWatch(enabled: boolean, until?: number): Promise<void>;
  notify(content: NotificationContent): Promise<void>;
  /**
   * Tira da barra os avisos já mostrados e cancela os lembretes de aula e
   * de avaliações (logout, troca de conta ou conta recusada na restauração).
   */
  clearPosted(): Promise<void>;
}

/** Armazenamento por conta (o logout apaga). */
export interface NotificationStore {
  read<T>(scope: string, key: string): Promise<T | null>;
  write<T>(scope: string, key: string, value: T): Promise<void>;
}

export type ActiveAccount = { scope: string; period: string };

/** Recursos acadêmicos que a verificação compara. */
export type CachedResource =
  'grades' | 'partial-rid' | 'enrollment-result' | 'schedule';

/**
 * A mesma cópia que o app mostra (cache das consultas): o que a verificação
 * lê ali já foi visto, e o que ela grava aparece no app sem nova consulta.
 */
export interface AcademicCachePort {
  read<T>(
    account: ActiveAccount,
    resource: CachedResource,
  ): { data: T; updatedAt: number } | null;
  write<T>(account: ActiveAccount, resource: CachedResource, data: T): void;
  /** Grava o cache em disco antes de o processo poder morrer. */
  flush(): Promise<void>;
}

/** Desligamento remoto (aviso remoto, `disabledFeatures: ["notifications"]`). */
export interface RemoteSwitch {
  disabled(): boolean;
  subscribe(listener: () => void): () => void;
}
