import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTheme } from 'styled-components/native';

import { Icon, Text, type IconName } from '@components/ui';
import type { AttendedClassesSchedule } from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { toIsoDate } from '@root/modules/attendance/domain/attendance';
import {
  classEvaluation,
  type Evaluation,
} from '@root/modules/evaluations/domain/evaluations';
import { TYPE_LABEL } from '@root/modules/evaluations/presentation/evaluationText';
import type { ClassRooms } from '@root/modules/rooms/domain/rooms';

import {
  classProgress,
  duration,
  leftVerb,
  minutesLabel,
  minutesOfDay,
  slotsBetween,
  WEEKDAY_NAMES,
  weekdayOf,
  type ClassRoom,
  type NextClass,
} from '../scheduleFormat';
import {
  Chevron,
  ElapsedBar,
  Main,
  Row,
  StaticRow,
  TimeColumn,
  Until,
} from './NextClassCard.styles';

/** "Faltam 35 min", "Hoje · em 22 min" ou o dia da semana (informação neutra). */
export function When({ next, now }: { next: NextClass; now: Date }) {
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

/** "Sala 5098 F" e "5º andar" não quebram no meio; um nome comprido, sim. */
export const unbroken = (text: string) =>
  text
    .split(' · ')
    .map(part => (part.length < 17 ? part.replace(/ /g, '\u00a0') : part))
    .join(' · ');

/** De quem é a sala, quando não é do Aluno Online nem uma resposta da turma. */
export function roomTag(
  rooms: ClassRooms | null,
): { icon: IconName; label: string } | null {
  if (rooms?.from !== 'mine') return null;
  switch (rooms.note?.origin) {
    case 'wrote':
      return { icon: 'edit', label: 'Você anotou' };
    case 'switched':
      return { icon: 'group', label: 'Da turma' };
    default:
      return null;
  }
}

/** "P2 nesta aula", quando a prova anotada cai nela. */
export function examText(
  { item, dayOffset }: NextClass,
  now: Date,
  evaluations: readonly Evaluation[],
): string | null {
  const exam = classEvaluation(
    evaluations,
    subjectKey(item.class?.id ?? item.subject_id),
    toIsoDate(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset),
    ),
    { start: item.start_time_in_minutes, end: item.end_time_in_minutes },
  );
  return exam ? `${TYPE_LABEL[exam.type]} nesta aula` : null;
}

/** A barra do que já passou da aula, no topo do card, de ponta a ponta. */
export function Elapsed({
  item,
  now,
}: {
  item: AttendedClassesSchedule;
  now: Date;
}) {
  return (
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
  );
}

type CardRowProps = {
  /** "14:20". */
  time: string;
  /** "até 17:50" ou "em 2h05". */
  until: string;
  /** Linha menor, com um fio em cima: o que vem depois. */
  after?: boolean;
  /** Sem `onPress`, a linha só informa e fica sem a seta. */
  onPress?: () => void;
  /** Resumo lido em voz alta; sem toque e sem ele, cada texto é lido sozinho. */
  accessibilityLabel?: string;
  /** No lugar da seta, numa linha sem toque. */
  trailing?: React.ReactNode;
  children: React.ReactNode;
};

/** As colunas do card: horário, fio vertical e o resto. */
export function CardRow({
  time,
  until,
  after = false,
  accessibilityLabel,
  trailing,
  onPress,
  children,
}: CardRowProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const columns = (
    <>
      <TimeColumn $fontScale={fontScale}>
        <Text
          variant={after ? 'body' : 'titleL'}
          weight="semibold"
          tabular
          maxFontSizeMultiplier={1.6}
        >
          {time}
        </Text>
        <Until variant="meta" tone="muted">
          {until}
        </Until>
      </TimeColumn>
      <Main>{children}</Main>
    </>
  );
  if (!onPress)
    return (
      <StaticRow
        $after={after}
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
      >
        {columns}
        {trailing}
      </StaticRow>
    );
  return (
    <Row
      $after={after}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) =>
        pressed && { backgroundColor: theme.colors.surfacePressed }
      }
    >
      {columns}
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

/** "Depois: LEE 09": a aula seguinte ou a outra sala da mesma aula. */
export function Later({ children }: { children: string }) {
  return (
    <Text variant="body" weight="semibold">
      <Text variant="body" tone="muted">
        {'Depois: '}
      </Text>
      {children}
    </Text>
  );
}

/** A aula muda de sala no meio: a hora, quanto falta e para onde. */
export function RoomRow({
  next: { item, dayOffset },
  now,
  room: { from, until, room, place },
  building,
  onPress,
}: {
  next: NextClass;
  now: Date;
  room: ClassRoom;
  /** O prédio da sala de antes: só aparece de novo se mudar. */
  building: string;
  onPress?: (item: AttendedClassesSchedule) => void;
}) {
  const time = minutesLabel(from);
  const when =
    dayOffset === 0
      ? `em ${duration(from - minutesOfDay(now))}`
      : `até ${minutesLabel(until)}`;
  const where = place
    .split(' · ')
    .filter(part => part !== building)
    .join(' · ');
  const said = `Depois, às ${time}, ${when}: ${[room, where]
    .filter(Boolean)
    .join(', ')}`;
  return (
    <CardRow
      after
      time={time}
      until={when}
      accessibilityLabel={onPress ? `${said}. Ver a disciplina` : said}
      onPress={onPress && (() => onPress(item))}
    >
      <Later>{unbroken(room)}</Later>
      <Text variant="meta" tone="muted">
        {unbroken(
          [slotsBetween(from, until), where].filter(Boolean).join(' · '),
        )}
      </Text>
    </CardRow>
  );
}
