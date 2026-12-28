import React from 'react';
import styled from 'styled-components/native';

import {
  BottomSheet,
  Button,
  ChipGroup,
  FilterChip,
  Text,
  TimeField,
} from '@components/ui';
import { REMINDER_KEYS } from '@root/modules/evaluations/domain/evaluations';
import { REMINDER_LABEL } from '@root/modules/evaluations/presentation/evaluationText';
import type { EvaluationDefaults } from '@root/modules/notifications/domain/preferences';

const Times = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.md}px;
  margin-top: ${({ theme }) => theme.spacing.xl}px;
`;

const Half = styled.View`
  flex: 1;
`;

const Note = styled(Text)`
  margin-top: ${({ theme }) => theme.spacing.md}px;
`;

type Props = {
  visible: boolean;
  onClose: () => void;
  value: EvaluationDefaults;
  /**
   * Parte dos padrões já salvos, não dos desta folha: dois toques seguidos (ou
   * um horário e um toque) não se desfazem.
   */
  onChange: (
    change: (current: EvaluationDefaults) => Partial<EvaluationDefaults>,
  ) => void;
};

/** Os lembretes que uma prova ou trabalho novo já traz. */
export function DefaultsSheet({ visible, onClose, value, onChange }: Props) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Lembretes das novas"
      footer={<Button label="Pronto" onPress={onClose} />}
    >
      <ChipGroup accessibilityLabel="Lembretes das próximas avaliações">
        {REMINDER_KEYS.map(key => (
          <FilterChip
            key={key}
            label={REMINDER_LABEL[key]}
            selected={value.reminders.includes(key)}
            onPress={() =>
              onChange(current => ({
                reminders: REMINDER_KEYS.filter(item =>
                  item === key
                    ? !current.reminders.includes(key)
                    : current.reminders.includes(item),
                ),
              }))
            }
          />
        ))}
      </ChipGroup>
      <Times>
        <Half>
          <TimeField
            label="Dias antes, às"
            accessibilityLabel="Horário padrão dos lembretes de dias antes"
            value={value.earlyTime}
            onChange={earlyTime => onChange(() => ({ earlyTime }))}
          />
        </Half>
        <Half>
          <TimeField
            label="No dia, às"
            accessibilityLabel="Horário padrão do lembrete no dia"
            value={value.dayTime}
            onChange={dayTime => onChange(() => ({ dayTime }))}
          />
        </Half>
      </Times>
      <Note variant="meta" tone="muted">
        As que você já anotou não mudam.
      </Note>
    </BottomSheet>
  );
}
