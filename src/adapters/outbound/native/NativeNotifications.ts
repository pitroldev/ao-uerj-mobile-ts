import { PermissionsAndroid, Platform } from 'react-native';

import NativeAppNotifications, {
  type Spec,
} from '@root/specs/NativeAppNotifications';
import type {
  NotificationDevicePort,
  PermissionState,
} from '@root/modules/notifications/application/ports';

type Permissions = Pick<
  typeof PermissionsAndroid,
  'request' | 'PERMISSIONS' | 'RESULTS'
>;

type Options = {
  os?: typeof Platform.OS;
  permissions?: Permissions;
  /** Nível da API do Android (o pedido de permissão existe a partir do 33). */
  apiLevel?: number;
};

/** O token de push do APNs, em hex (hoje 64 caracteres; a Apple diz que pode crescer). */
const PUSH_TOKEN = /^[0-9a-f]{64,200}$/i;

/**
 * Avisos pelo módulo nativo local. No Android: canais, lembretes com
 * AlarmManager e as tarefas sem tela com WorkManager. No iOS: lembretes
 * agendados no UNUserNotificationCenter, a verificação no portal e "Avisar
 * quando voltar" pelo BGTaskScheduler, quando o iOS deixar, e o token de push
 * do "Me avise se o grupo se formar" (sem as leituras a cada 15 minutos da
 * Companhia agora e do Agora no campus). `null` onde o módulo não existe.
 */
export function createNativeNotifications(
  module: Spec | null | undefined = NativeAppNotifications,
  {
    os = Platform.OS,
    permissions = PermissionsAndroid,
    apiLevel = os === 'android' ? Number(Platform.Version) : 0,
  }: Options = {},
): NotificationDevicePort | null {
  if (!module) return null;
  const enabled = async () =>
    (await module.areNotificationsEnabled()) ? 'granted' : 'denied';
  // Uma build da loja anterior ao push (até a 2.19.0) não tem o método: com
  // o JS novo por OTA, o iPhone fica como antes, sem o push do servidor.
  const pushing =
    os === 'ios' && typeof module.remoteNotificationToken === 'function';
  return {
    backgroundChecks: os === 'android' || os === 'ios',
    frequentWatches: os === 'android',
    pushWatches: pushing,
    async remoteNotificationToken() {
      if (!pushing) return null;
      const token: unknown = await module.remoteNotificationToken();
      return typeof token === 'string' && PUSH_TOKEN.test(token) ? token : null;
    },
    permission: enabled,
    async requestPermission(): Promise<PermissionState> {
      if ((await enabled()) === 'granted') return 'granted';
      // O iOS pergunta uma vez; depois da recusa, só os Ajustes liberam.
      if (os === 'ios')
        return (await module.requestPermission()) === 'granted'
          ? 'granted'
          : 'blocked';
      // Antes do Android 13 não há pedido: a chave fica nas configurações.
      if (apiLevel < 33) return 'blocked';
      const result = await permissions.request(
        permissions.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (result === permissions.RESULTS.GRANTED)
        // concedida, mas desligada no sistema: só as configurações resolvem
        return (await enabled()) === 'granted' ? 'granted' : 'blocked';
      return result === permissions.RESULTS.NEVER_ASK_AGAIN
        ? 'blocked'
        : 'denied';
    },
    openSettings: () => module.openNotificationSettings(),
    exactAlarmsAllowed: () => module.canScheduleExactAlarms(),
    openExactAlarmSettings: () => module.openExactAlarmSettings(),
    setClassReminders: plan =>
      module.setClassReminders(plan ? JSON.stringify(plan) : ''),
    setEvaluationReminders: plan =>
      module.setEvaluationReminders(plan ? JSON.stringify(plan) : ''),
    setCompanionReminders: plan =>
      module.setCompanionReminders(plan ? JSON.stringify(plan) : ''),
    async consumeDoneEvaluations() {
      const ids: unknown = await module.consumeDoneEvaluations();
      return Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === 'string')
        : [];
    },
    setPortalCheck: (on, intervalHours) =>
      module.setPortalCheck(on, intervalHours),
    setPortalReturnWatch: on => module.setPortalReturnWatch(on),
    // Os binários anteriores seguem com a leitura periódica.
    setCompanionWatch: (on, closesAt) =>
      on && closesAt && typeof module.setDepartureWatch === 'function'
        ? module.setDepartureWatch(closesAt)
        : module.setCompanionWatch(on),
    setCampusWatch: (on, until) =>
      on && until && typeof module.setCampusFollow === 'function'
        ? module.setCampusFollow(until)
        : module.setCampusWatch(on),
    notify: content => module.notify(content),
    clearPosted: () => module.clearNotifications(),
  };
}
