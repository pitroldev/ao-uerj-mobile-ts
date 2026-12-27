import { PermissionsAndroid, Platform } from 'react-native';

import NativeClassCalendar, {
  type Spec,
} from '@root/specs/NativeClassCalendar';
import type {
  CalendarPermission,
  ClassCalendarDevicePort,
  GoogleCalendar,
} from '@root/modules/calendar/application/ports';

type Options = {
  os?: typeof Platform.OS;
  permissions?: Pick<
    typeof PermissionsAndroid,
    'request' | 'PERMISSIONS' | 'RESULTS'
  >;
};

const known = (state: string): CalendarPermission =>
  state === 'granted' || state === 'denied' ? state : 'blocked';

const role = (value: string): GoogleCalendar =>
  value === 'main' || value === 'other' ? value : 'none';

/**
 * O calendário do app no calendário do celular, pelo módulo nativo local. No
 * Android, só com a permissão de gravar; no iPhone, com o acesso total. `null`
 * onde o módulo não existe.
 */
export function createNativeClassCalendar(
  module: Spec | null | undefined = NativeClassCalendar,
  { os = Platform.OS, permissions = PermissionsAndroid }: Options = {},
): ClassCalendarDevicePort | null {
  if (!module) return null;
  return {
    permission: async () => known(await module.permission()),
    async requestPermission() {
      if (os !== 'android') return known(await module.requestPermission());
      const { PERMISSIONS, RESULTS } = permissions;
      const answer = await permissions.request(PERMISSIONS.WRITE_CALENDAR);
      if (answer === RESULTS.GRANTED) return 'granted';
      return answer === RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
    },
    create: () => module.create(),
    apply: changes => module.apply(JSON.stringify(changes)),
    remove: () => module.remove(),
    googleCalendar: async () => role(await module.googleCalendar()),
    openGoogleCalendar: () => module.openGoogleCalendar(),
  };
}
