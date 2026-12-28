import React, { useState } from 'react';
import { useTheme } from 'styled-components/native';

import { Button, Text } from '@components/ui';
import {
  dayLabel,
  WEEKDAY_NAMES,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import { fromIsoDate } from '@root/modules/attendance/domain/attendance';

import {
  offRuns,
  shownRows,
  type CalendarDay,
  type CalendarRow,
  type SubjectCalendar as Calendar,
} from './calendarWeeks';
import { dayLook, daySpoken, examLabel, type DayLook } from './dayText';
import { Hatch } from './Hatch';
import {
  Box,
  Break,
  BreakPill,
  Cell,
  CellButton,
  DayName,
  DayNumber,
  Month,
  More,
  OffRun,
  Week,
  Weeks,
} from './SubjectCalendar.styles';

type Props = {
  calendar: Calendar;
  /** As avaliações que ainda vêm: o dia delas fica azul. */
  upcoming: ReadonlySet<string>;
  /** Um dia que já passou marca a falta; um que vem anota a prova. */
  onDay: (day: CalendarDay) => void;
};

/**
 * As semanas do período: os dias de aula em caixinhas (tracejadas nos que
 * vêm), as faltas em vermelho, as provas em azul e os dias sem aula riscados.
 */
export function SubjectCalendar({ calendar, upcoming, onDay }: Props) {
  const [earlier, setEarlier] = useState(false);
  const [later, setLater] = useState(false);
  const rows = shownRows(calendar, { earlier, later });
  return (
    <Weeks>
      <Week importantForAccessibility="no-hide-descendants">
        {WEEKDAY_NAMES.map(name => (
          <Cell key={name} accessibilityElementsHidden $low>
            <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.6}>
              {name[0]}
            </Text>
          </Cell>
        ))}
      </Week>
      {calendar.start > 0 && !earlier ? (
        <More>
          <Button
            variant="text"
            size="sm"
            icon="expand_less"
            label={`Ver desde ${dayLabel(fromIsoDate(calendar.first))}`}
            onPress={() => setEarlier(true)}
          />
        </More>
      ) : null}
      {rows.map(({ row, month }) => (
        <React.Fragment key={row.from}>
          {month ? (
            <Month variant="meta" weight="semibold">
              {month}
            </Month>
          ) : null}
          <Row row={row} upcoming={upcoming} onDay={onDay} />
        </React.Fragment>
      ))}
      {calendar.end < calendar.rows.length && !later ? (
        <More>
          <Button
            variant="text"
            size="sm"
            icon="expand_more"
            label={`Ver até ${dayLabel(fromIsoDate(calendar.last))}`}
            onPress={() => setLater(true)}
          />
        </More>
      ) : null}
    </Weeks>
  );
}

const share = (days: number) => `${(days * 100) / 7}%` as const;

function Row({
  row,
  upcoming,
  onDay,
}: { row: CalendarRow } & Omit<Props, 'calendar'>) {
  if (row.kind === 'break')
    return (
      <Break>
        <Hatch />
        <BreakPill>
          <Text variant="meta" weight="medium">
            {`Recesso até ${dayLabel(fromIsoDate(row.until))}`}
          </Text>
        </BreakPill>
      </Break>
    );
  return (
    <Week>
      {offRuns(row.days).map(({ start, length }) => (
        <OffRun
          key={start}
          style={{ left: share(start), width: share(length) }}
        >
          <Hatch />
        </OffRun>
      ))}
      {row.days.map((day, index) =>
        day ? (
          <Day
            key={day.date}
            day={day}
            look={dayLook(day, upcoming)}
            onPress={() => onDay(day)}
          />
        ) : (
          <Cell key={index} />
        ),
      )}
    </Week>
  );
}

function Day({
  day,
  look,
  onPress,
}: {
  day: CalendarDay;
  look: DayLook;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors, status } = theme;
  const label = examLabel(day.evaluations);
  let color = colors.ink;
  if (look === 'exam') color = colors.onFill;
  else if (look === 'missed') color = colors.background;
  else if (look === 'partly') color = status.bad.ink;
  else if (day.today) color = colors.accent;
  else if (look === 'plain') color = colors.inkMuted;

  const content = (
    <Box $look={look} $today={day.today}>
      <DayNumber
        weight={look === 'plain' && !day.today ? 'regular' : 'semibold'}
        color={color}
        maxFontSizeMultiplier={1.6}
        tabular
        $named={Boolean(label)}
      >
        {fromIsoDate(day.date).getDate()}
      </DayNumber>
      {label ? (
        <DayName
          variant="caption"
          weight="semibold"
          color={color}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
        >
          {label}
        </DayName>
      ) : null}
    </Box>
  );
  const spoken = daySpoken(day, look);
  // o que passou sem aula e o feriado não têm o que marcar
  const still = day.past
    ? !day.meetings.length
    : day.off && !day.evaluations.length;
  if (still)
    return (
      <Cell
        accessible={spoken !== null}
        accessibilityLabel={spoken?.accessibilityLabel}
        importantForAccessibility={spoken ? 'yes' : 'no-hide-descendants'}
        accessibilityElementsHidden={!spoken}
      >
        {content}
      </Cell>
    );
  return (
    <CellButton
      onPress={onPress}
      // um dia comum que vem também anota um prazo; para quem ouve a tela, o
      // caminho é "Anotar prova ou trabalho", sem passar por cada dia
      accessible={spoken !== null}
      importantForAccessibility={spoken ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!spoken}
      {...spoken}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      {content}
    </CellButton>
  );
}
