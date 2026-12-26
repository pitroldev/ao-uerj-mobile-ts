import React from 'react';

import { ListRow, Switch } from '@components/ui';
import type {
  SeatAlert,
  SeatAlertTarget,
} from '@root/modules/seat-alerts/domain/seatAlerts';
import { switchNote } from '@root/modules/seat-alerts/presentation/seatAlertText';
import { useSeatAlertToggle } from '@root/modules/seat-alerts/presentation/useSeatAlerts';

type Props = {
  target: SeatAlertTarget & { subjectName: string };
  /** A turma está lotada na página da disciplina. */
  full: boolean;
  /** O aviso ligado; `undefined`: desligado. */
  alert: SeatAlert | undefined;
};

const TITLE = 'Avisar se abrir vaga';

/** O interruptor do aviso de vaga, embaixo da turma lotada. */
export function SeatAlertSwitch({ target, full, alert }: Props) {
  const toggle = useSeatAlertToggle(target);
  // anda na hora; se o servidor recusar, volta
  const on = toggle.isPending ? toggle.variables : alert !== undefined;
  const note = on && alert ? switchNote(alert, full) : undefined;
  return (
    <ListRow
      dense
      inset={0}
      divider={false}
      title={TITLE}
      titleWeight="regular"
      meta={note}
      trailing={<Switch value={on} />}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled: toggle.isPending }}
      accessibilityLabel={[`${TITLE} na turma ${target.classNumber}`, note]
        .filter(Boolean)
        .join('. ')}
      disabled={toggle.isPending}
      onPress={() => toggle.mutate(!on)}
    />
  );
}
