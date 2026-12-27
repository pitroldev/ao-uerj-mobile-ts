import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { ClassNotice } from '@features/CampusNow/CampusContext';
import { useNavigation } from '@react-navigation/native';
import { hasMapLocation } from '@root/modules/campus-map/domain/parseLocation';
import { useTheme } from 'styled-components/native';

import {
  Card,
  Button,
  Icon,
  Section,
  SHIFT_LABEL,
  StatusLabel,
  Text,
} from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import {
  classEvaluation,
  type Evaluation,
} from '@root/modules/evaluations/domain/evaluations';
import { TYPE_LABEL } from '@root/modules/evaluations/presentation/evaluationText';

import {
  classProgress,
  duration,
  findNextClass,
  findNextClassToday,
  leftVerb,
  shiftOf,
  slotRange,
  splitLocation,
  WEEKDAY_NAMES,
  weekdayOf,
  type NextClass,
} from '../scheduleFormat';
import {
  Chevron,
  ElapsedBar,
  ExamTag,
  Main,
  MetaRow,
  Row,
  TimeColumn,
  Until,
} from './NextClassCard.styles';

type Props = {
  data: AttendedClassesSchedule[];
  now: Date;
  /** Toque na aula: abre "Disciplinas em Curso" com a disciplina em foco. */
  onPress: (item: AttendedClassesSchedule) => void;
  /** Provas e trabalhos anotados: a aula avisa quando tem prova nela. */
  evaluations?: readonly Evaluation[];
  /** O botão "Ver no mapa" abaixo do card (Personalizar o Início). */
  showMap?: boolean;
};

const NO_EVALUATIONS: readonly Evaluation[] = [];

/** "Faltam 35 min", "Hoje · em 22 min" ou o dia da semana (informação neutra). */
function When({ next, now }: { next: NextClass; now: Date }) {
  if (next.ongoing) {
    const { minutesLeft } = classProgress(next.item, now);
    return (
      <Text tone="muted" numberOfLines={1}>
        {`${leftVerb(minutesLeft)} `}
        <Text weight="semibold">{duration(minutesLeft)}</Text>
      </Text>
    );
  }
  if (next.dayOffset === 0 && next.inMinutes != null) {
    return (
      <Text tone="muted" numberOfLines={1}>
        {'Hoje · '}
        <Text weight="semibold">em {duration(next.inMinutes)}</Text>
      </Text>
    );
  }
  return (
    <Text weight="semibold" numberOfLines={1}>
      {WEEKDAY_NAMES[weekdayOf(next.item)]}
    </Text>
  );
}

type ClassRowProps = {
  next: NextClass;
  now: Date;
  onPress: (item: AttendedClassesSchedule) => void;
  evaluations: readonly Evaluation[];
  /** A aula de depois da atual: linha menor, com quanto falta para começar. */
  after?: boolean;
};

/** Uma aula do card: horário, fio vertical, disciplina, tempos e sala. */
function ClassRow({
  next,
  now,
  onPress,
  evaluations,
  after = false,
}: ClassRowProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const { item } = next;
  const shift = shiftOf(item.start_time_in_minutes);
  const { room, place } = splitLocation(
    item.class?.uerjLocation,
    item.class?.id,
  );
  const classDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + next.dayOffset,
  );
  const exam = classEvaluation(
    evaluations,
    subjectKey(item.class?.id ?? item.subject_id),
    toIsoDate(classDate),
    { start: item.start_time_in_minutes, end: item.end_time_in_minutes },
  );
  const examText = exam ? `${TYPE_LABEL[exam.type]} nesta aula` : null;
  const startsIn =
    after && next.inMinutes != null ? `em ${duration(next.inMinutes)}` : null;
  const label = `${[
    after ? `Depois: ${item.class.name}` : item.class.name,
    `${item.startTimeAlias} às ${item.endTimeAlias}`,
    startsIn,
    room,
    examText,
  ]
    .filter(Boolean)
    .join(', ')}. Ver disciplinas em curso`;

  return (
    <Row
      $after={after}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onPress(item)}
      style={({ pressed }) =>
        pressed && { backgroundColor: theme.colors.surfacePressed }
      }
    >
      <TimeColumn $fontScale={fontScale}>
        <Text
          variant={after ? 'body' : 'titleL'}
          weight="semibold"
          tabular
          maxFontSizeMultiplier={1.6}
        >
          {item.startTimeAlias}
        </Text>
        <Until variant="meta" tone="muted">
          {startsIn ?? `até ${item.endTimeAlias}`}
        </Until>
      </TimeColumn>
      <Main>
        <Text variant={after ? 'body' : 'headline'} weight="semibold">
          {after ? (
            <Text variant="body" tone="muted">
              {'Depois: '}
            </Text>
          ) : null}
          {item.class.name}
        </Text>
        <MetaRow>
          {after ? null : (
            <StatusLabel tone={shift} label={SHIFT_LABEL[shift]} />
          )}
          <Text variant="meta" tone="muted">
            {slotRange(item)} · {room}
          </Text>
        </MetaRow>
        {place && !after ? (
          <Text variant="meta" tone="muted">
            {place}
          </Text>
        ) : null}
        {examText ? (
          <ExamTag tone="info" icon="event" label={examText} />
        ) : null}
      </Main>
      <Chevron>
        <Icon
          name="chevron_right"
          size={theme.sizes.icon.lg}
          color={theme.colors.inkMuted}
        />
      </Chevron>
    </Row>
  );
}

/**
 * "Próxima aula" (o único card acima da dobra): horário em destaque, fio
 * vertical, disciplina, turno com ponto, tempos, sala e local. Durante a aula
 * vira "Aula atual": quanto falta para acabar, a barra do que já passou e a
 * aula de depois, se ainda houver outra no dia.
 */
export const NextClassCard = React.memo(function NextClassCard({
  data,
  now,
  onPress,
  evaluations = NO_EVALUATIONS,
  showMap = true,
}: Props) {
  const navigation = useNavigation();
  const next = findNextClass(data ?? [], now);
  if (!next) return null;

  const { item } = next;
  const after = next.ongoing ? findNextClassToday(data, now) : null;

  return (
    <Section
      title={next.ongoing ? 'Aula atual' : 'Próxima aula'}
      note={<When next={next} now={now} />}
    >
      <Card padding={0}>
        {next.ongoing ? (
          // o título já diz quanto falta: a barra é só para os olhos
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <ElapsedBar
              thin
              value={classProgress(item, now).elapsed}
              accessibilityLabel="Quanto da aula já passou"
            />
          </View>
        ) : null}
        <ClassRow
          next={next}
          now={now}
          onPress={onPress}
          evaluations={evaluations}
        />
        {after ? (
          <ClassRow
            after
            next={after}
            now={now}
            onPress={onPress}
            evaluations={evaluations}
          />
        ) : null}
      </Card>
      {next.dayOffset === 0 ? (
        <ClassNotice mode="next" schedule={[item]} now={now} />
      ) : null}
      {showMap && hasMapLocation(item.class.uerjLocation, item.class.id) ? (
        <Button
          // com a aula de depois logo acima, "no mapa" precisa dizer qual sala
          label={after ? 'Ver sala atual no mapa' : 'Ver no mapa'}
          icon="location_on"
          variant="text"
          onPress={() =>
            navigation.navigate('Mapa', {
              location: item.class.uerjLocation,
              subjectId: item.class.id,
            })
          }
        />
      ) : null}
    </Section>
  );
});
