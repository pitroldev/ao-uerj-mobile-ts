import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/** Aviso mostrado na hora (verificação no portal). */
type NativeNotification = {
  /** O mesmo id substitui o aviso anterior. */
  id: string;
  /**
   * `class-reminders`, `grades`, `enrollment`, `documents`, `companion` ou
   * `campus`.
   */
  channel: string;
  title: string;
  body: string;
  /** Versão da tela de bloqueio quando o aparelho oculta conteúdo sensível. */
  publicTitle: string;
  publicBody: string;
  /** Tela aberta ao tocar: `home`, `documents`, `companion` ou `campus`. */
  target: string;
};

/** Uma rodada da verificação em segundo plano no iPhone (BGTaskScheduler). */
type BackgroundTask = {
  /** O mesmo id volta em `setTaskCompleted`. */
  id: string;
  /**
   * `return` ("Avisar quando voltar") e `check` (a verificação no portal),
   * nessa ordem: os que venceram nesta rodada.
   */
  modes: Array<string>;
};

export interface Spec extends TurboModule {
  /** Avisos liberados para o app (permissão do Android 13+ e chave do sistema). */
  areNotificationsEnabled(): Promise<boolean>;
  /**
   * Pede a permissão de avisos: `granted` ou `blocked`. É o caminho do iOS;
   * no Android o pedido sai do `PermissionsAndroid` e aqui só se lê o estado.
   */
  requestPermission(): Promise<string>;
  /** Abre as configurações de notificação do app. */
  openNotificationSettings(): Promise<void>;
  /** Lembretes no horário exato; sempre `true` antes do Android 12. */
  canScheduleExactAlarms(): Promise<boolean>;
  /** Abre "Alarmes e lembretes" do app (Android 12+). */
  openExactAlarmSettings(): Promise<void>;
  /**
   * Substitui os lembretes de aula pelo JSON de um `ReminderPlan`; texto vazio
   * cancela todos. O Android repete cada um toda semana até `expiresAt`.
   */
  setClassReminders(plan: string): Promise<void>;
  /**
   * Substitui os lembretes das avaliações pelo JSON de um
   * `EvaluationReminderPlan`; texto vazio cancela todos. Cada um é um aviso
   * de data única, no canal `evaluations`, mostrado uma vez só.
   */
  setEvaluationReminders(plan: string): Promise<void>;
  /**
   * Substitui os avisos da Companhia agora pelo JSON de um
   * `CompanionReminderPlan`; texto vazio cancela todos. Cada um é um aviso de
   * data única, no canal `companion`, mostrado uma vez só, que abre a tela
   * da Companhia agora.
   */
  setCompanionReminders(plan: string): Promise<void>;
  /**
   * No iPhone, o token APNs em hexadecimal para os avisos do servidor.
   * Retorna `null` sem permissão, sem resposta a tempo ou no Android.
   */
  remoteNotificationToken(): Promise<string | null>;
  /**
   * Ids das avaliações com "Já fiz" tocado no aviso desde a última leitura
   * (os lembretes delas já pararam); lidos uma vez.
   */
  consumeDoneEvaluations(): Promise<Array<string>>;
  /**
   * Liga (a cada `intervalHours`) ou desliga a verificação no portal. No
   * iPhone, o intervalo é o mínimo: o iOS decide quando a rodada acontece.
   */
  setPortalCheck(enabled: boolean, intervalHours: number): Promise<void>;
  /**
   * Liga ou desliga o teste do portal a cada 15 min, com rede, para o aviso
   * "Avisar quando voltar" (a mesma tarefa sem tela, no modo `return`). No
   * iPhone, 15 min é o mínimo, como na verificação.
   */
  setPortalReturnWatch(enabled: boolean): Promise<void>;
  /**
   * iPhone: o JS já assina `onBackgroundTask` e `onBackgroundTaskExpired`, e
   * o módulo entrega as rodadas guardadas e as próximas. No Android, nada: o
   * WorkManager inicia a tarefa sem tela.
   */
  listenBackgroundTasks(): Promise<void>;
  /**
   * iPhone: a rodada `taskId` terminou, e o iOS pode suspender o app logo
   * depois. No Android, nada.
   */
  setTaskCompleted(taskId: string, success: boolean): Promise<void>;
  /**
   * Liga ou desliga a leitura periódica do pedido de companhia no Android.
   */
  setCompanionWatch(enabled: boolean): Promise<void>;
  /** Android. Além da leitura periódica, verifica o pedido no limite do aceite. */
  setDepartureWatch(closesAt: number): Promise<void>;
  /**
   * Liga ou desliga a leitura do Agora no campus a cada 15 min, com rede (a
   * mesma tarefa sem tela, no modo `campus`). No iPhone, nada.
   */
  setCampusWatch(enabled: boolean): Promise<void>;
  /** Android. Verificações adicionais só enquanto há um pedido ou alerta em aberto. */
  setCampusFollow(until: number): Promise<void>;
  notify(notification: NativeNotification): Promise<void>;
  /**
   * Cancela os lembretes de aula, de avaliações e da Companhia agora, esquece os "Já fiz" não
   * lidos e tira da barra todos os avisos do app (logout ou troca de conta).
   */
  clearNotifications(): Promise<void>;
  /** Destino do último aviso tocado (que abriu ou trouxe o app de volta); lido uma vez. */
  consumeLaunchTarget(): Promise<string | null>;
  /** Aviso tocado com o app em memória: o destino se lê com `consumeLaunchTarget`. */
  readonly onOpenTarget: CodegenTypes.EventEmitter<string>;
  /**
   * iPhone: uma rodada em segundo plano começou (o app pode ter aberto só
   * para ela, sem tela). Só depois de `listenBackgroundTasks`.
   */
  readonly onBackgroundTask: CodegenTypes.EventEmitter<BackgroundTask>;
  /** iPhone: o tempo da rodada (o id) acabou; o JS para e a encerra. */
  readonly onBackgroundTaskExpired: CodegenTypes.EventEmitter<string>;
}

/**
 * Módulo local: android/app/.../notifications e
 * ios/AOUerjMobile/Native/AppNotificationsModule.mm.
 */
export default TurboModuleRegistry.get<Spec>('AppNotifications');
