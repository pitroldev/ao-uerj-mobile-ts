import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { snackbar } from '@components/ui';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import { isFeatureDisabled } from '@root/modules/delivery/domain/appStatus';
import { useRemoteStatus } from '@root/modules/delivery/presentation/DeliveryProvider';
import {
  useCampusNotices,
  useCampusNowState,
} from '@root/modules/campus-now/presentation/useCampusNow';

/** Acompanhar também enquanto o aluno está em outra tela, por exemplo na grade. */
export function CampusUpdates() {
  const { status } = useRemoteStatus();
  const { trackingUntil } = useCampusNowState();
  const now = useNow().getTime();
  if (trackingUntil <= now || isFeatureDisabled(status, 'campus')) return null;
  return <Watching />;
}

function Watching() {
  const { data } = useCampusNotices();
  const previous = useRef(new Set<string>());
  useEffect(() => {
    const items = data?.live?.watches ?? [];
    for (const entry of items) {
      if (
        entry.answeredAt &&
        entry.message &&
        previous.current.has(entry.id) &&
        AppState.currentState === 'active' &&
        entry.expiresAt > Date.now()
      ) {
        snackbar.success(
          entry.reason === 'request'
            ? 'Responderam ao seu pedido'
            : 'Mudança confirmada',
          entry.message,
        );
      }
    }
    previous.current = new Set(
      items.filter(w => w.answeredAt === null).map(w => w.id),
    );
  }, [data]);
  return null;
}
