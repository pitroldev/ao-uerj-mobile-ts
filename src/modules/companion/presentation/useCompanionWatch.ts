import { useEffect, useSyncExternalStore } from 'react';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';
import type { DepartureStatus } from '../domain/departure';

const noSubscription = () => () => undefined;
const noSnapshot = () => null;

export function useCompanionWatch(status: DepartureStatus | undefined) {
  const { notifications } = useAppServices();
  const { account } = useIdentity();
  const watch = notifications.companionWatch;
  const scope = account?.scope;
  const saved = useSyncExternalStore(
    watch?.subscribe ?? noSubscription,
    watch?.getSnapshot ?? noSnapshot,
  );
  useEffect(() => {
    void watch?.load();
  }, [scope, watch]);
  const departure = status?.departure;
  const local = saved?.scope === scope ? saved?.watch : null;
  useEffect(() => {
    if (
      status &&
      local &&
      (departure?.request !== local.request || departure.phase !== 'waiting')
    )
      void watch?.satisfied(local.request);
  }, [status, departure, local, watch]);

  return {
    supported: !!watch && (!watch.byPush || status?.pushAvailable === true),
    enabled:
      !!departure &&
      (watch?.byPush
        ? departure.notifying
        : local?.request === departure.request),
    async toggle() {
      if (!watch || !departure) return 'failed';
      if (
        watch.byPush
          ? departure.notifying
          : local?.request === departure.request
      ) {
        await watch.cancel(departure.request);
        return 'cancelled';
      }
      return watch.request(departure);
    },
  };
}
