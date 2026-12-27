import { useSyncExternalStore } from 'react';

import { useAppServices } from '@root/app/providers/AppServicesProvider';

/** As aulas no calendário do celular: o estado e as ações. */
export function useClassCalendar() {
  const { classCalendar } = useAppServices();
  const snapshot = useSyncExternalStore(
    classCalendar.subscribe,
    classCalendar.getSnapshot,
    classCalendar.getSnapshot,
  );
  return { snapshot, classCalendar };
}
