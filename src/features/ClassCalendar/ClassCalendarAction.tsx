import React, { useState } from 'react';
import styled from 'styled-components/native';

import { Button, snackbar } from '@components/ui';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import { planFacts } from '@root/modules/calendar/presentation/calendarText';
import { useClassCalendar } from '@root/modules/calendar/presentation/useClassCalendar';
import { ClassCalendarSheet, type CalendarPage } from './ClassCalendarSheet';

const Row = styled.View`
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

/**
 * No fim da "Semana": leva as aulas para o calendário do celular ou, com elas
 * lá, abre o que dá para fazer com elas. Some sem aulas pela frente e onde o
 * aparelho não tem o calendário.
 */
export function ClassCalendarAction({ now }: { now: Date }) {
  const { available, enabled, blocked, plan } = useClassCalendar().snapshot;
  // a folha muda quando o aluno adiciona as aulas, e continua igual enquanto
  // desce depois de tirar
  const [sheet, setSheet] = useState<{ visible: boolean; page: CalendarPage }>({
    visible: false,
    page: 'take',
  });
  const canAdd =
    available && plan !== null && planFacts(plan, toIsoDate(now)).length > 0;
  if (!enabled && !canAdd) return null;
  return (
    <Row>
      <Button
        block
        variant="outline"
        icon={
          !enabled
            ? 'calendar_month'
            : blocked
              ? 'sync_problem'
              : 'event_available'
        }
        label={enabled ? 'Aulas no calendário' : 'Levar para o calendário'}
        onPress={() => {
          // o "Aulas tiradas" passaria para a folha, em cima do botão dela
          snackbar.hide();
          setSheet({ visible: true, page: enabled ? 'added' : 'take' });
        }}
      />
      <ClassCalendarSheet
        {...sheet}
        now={now}
        onPage={page => setSheet({ visible: true, page })}
        onClose={() => setSheet({ ...sheet, visible: false })}
      />
    </Row>
  );
}
