import React from 'react';
import { useTheme } from 'styled-components/native';

import { Icon, ListRow, Tag, Text } from '@components/ui';
import {
  comingReminders,
  type Evaluation,
} from '@root/modules/evaluations/domain/evaluations';
import {
  countdown,
  remindersText,
  weekdayDate,
  whenText,
} from '@root/modules/evaluations/presentation/evaluationText';
import { useNotificationSettings } from '@root/modules/notifications/presentation/useNotificationSettings';

import { styles } from './AttendedSubject.styles';
import { typeName } from './dayText';

type Props = {
  evaluation: Evaluation;
  now: Date;
  onPress: () => void;
};

/** "P2 · Terça, 22/12", com a hora, o lembrete e quantos dias faltam. */
export function EvaluationRow({ evaluation, now, onPress }: Props) {
  const theme = useTheme();
  const { snapshot } = useNotificationSettings();
  // só promete o lembrete que o aparelho vai mesmo mostrar
  const reminded =
    snapshot.supported &&
    snapshot.permission === 'granted' &&
    !snapshot.remoteDisabled &&
    snapshot.preferences.evaluationReminders;
  const title = `${typeName(evaluation.type)} · ${weekdayDate(evaluation.date)}`;
  const details = [
    whenText(evaluation),
    reminded ? remindersText(comingReminders(evaluation, now)) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const left = countdown(evaluation.date, now);
  const { note } = evaluation;
  return (
    <ListRow
      leading={<Icon name="event" color={theme.colors.accent} />}
      title={title}
      subtitle={details}
      trailing={<Tag tone="info" label={left} style={styles.left} />}
      onPress={onPress}
      accessibilityLabel={`${title}, ${details}. ${left}.${
        note ? ` ${note}` : ''
      }`}
      accessibilityHint="Abre para editar"
    >
      {note ? (
        <Text variant="meta" tone="muted" numberOfLines={2}>
          {note}
        </Text>
      ) : null}
    </ListRow>
  );
}
