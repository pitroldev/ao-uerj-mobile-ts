import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { createNativeClassCalendar } from '@root/adapters/outbound/native/NativeClassCalendar';
import { ClassCalendar } from '@root/modules/calendar/application/ClassCalendar';
import type { ClassCalendarDevicePort } from '@root/modules/calendar/application/ports';
import { calendarText } from '@root/modules/calendar/presentation/calendarText';
import type { RemoteStatus } from '@root/modules/delivery/application/RemoteStatus';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import type { IdentityController } from '@root/modules/identity/application/IdentityController';
import type { PreferencesStore } from '@root/modules/identity/application/PreferencesStore';
import {
  activeAccount,
  onSavedScheduleChange,
  readSavedSchedule,
  type ScheduleRooms,
} from './savedSchedule';

type Dependencies = {
  queryClient: QueryClient;
  identity: Pick<IdentityController, 'getSnapshot' | 'subscribe'>;
  preferences: PreferencesStore;
  remoteStatus: Pick<RemoteStatus, 'load' | 'getSnapshot' | 'subscribe'>;
  rooms: ScheduleRooms;
  device?: ClassCalendarDevicePort | null;
};

/**
 * As aulas no calendário do celular: acompanham a grade salva da conta ativa
 * (a mesma do Início e do widget) e as datas do período, do aviso remoto.
 */
export function createClassCalendar({
  queryClient,
  identity,
  preferences,
  remoteStatus,
  rooms,
  device = createNativeClassCalendar(),
}: Dependencies) {
  const account = activeAccount(identity);
  const calendar = new ClassCalendar({
    device,
    store: preferences,
    account,
    schedule: owner =>
      readSavedSchedule(queryClient, owner, rooms)?.data ?? null,
    status: async () => {
      await remoteStatus.load();
      const { status } = remoteStatus.getSnapshot();
      return {
        terms: status?.terms ?? [],
        disabled: isFeatureDisabled(status, 'class-calendar'),
      };
    },
    text: calendarText,
    now: () => Date.now(),
  });
  if (device) {
    const refresh = () => {
      void calendar.refresh();
    };
    identity.subscribe(refresh);
    remoteStatus.subscribe(refresh);
    onSavedScheduleChange(queryClient, account, rooms, refresh);
    // de volta das configurações, talvez com o acesso liberado
    AppState.addEventListener('change', state => {
      if (state === 'active' && calendar.getSnapshot().blocked) refresh();
    });
    refresh();
  }
  return calendar;
}
