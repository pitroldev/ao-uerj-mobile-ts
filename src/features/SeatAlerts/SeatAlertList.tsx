import React from 'react';

import { List, ListRow, Section, StatusLabel } from '@components/ui';
import { useNow } from '@features/AttendedClassesSchedule/useNow';
import {
  alertKey,
  type SeatAlert,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import {
  alertDetail,
  seatStatus,
} from '@root/modules/seat-alerts/presentation/seatAlertText';
import { useSeatAlerts } from '@root/modules/seat-alerts/presentation/useSeatAlerts';

type Props = { onOpen: (subjectId: string) => void };

function AlertRow({
  alert,
  now,
  onOpen,
  divider,
}: Props & {
  alert: SeatAlert;
  now: Date;
  /** Repassado pelo `List`, que tira o fio do último item. */
  divider?: boolean;
}) {
  const status = seatStatus(alert, now.getTime());
  return (
    <ListRow
      divider={divider}
      leadingIcon="notifications"
      title={alert.subjectName}
      subtitle={alertDetail(alert)}
      facts={status ? <StatusLabel {...status} /> : null}
      chevron
      onPress={() => onOpen(alert.subjectId)}
    />
  );
}

/** As turmas que o aluno espera; sem nenhuma, não aparece. */
export function SeatAlertList({ onOpen }: Props) {
  const alerts = useSeatAlerts();
  const now = useNow();
  if (!alerts?.length) return null;
  return (
    <Section title="Avisos de vaga">
      <List>
        {alerts.map(alert => (
          <AlertRow
            key={alertKey(alert)}
            alert={alert}
            now={now}
            onOpen={onOpen}
          />
        ))}
      </List>
    </Section>
  );
}
