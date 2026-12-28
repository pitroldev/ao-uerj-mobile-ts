import React from 'react';
import { useTheme } from 'styled-components/native';

import { Button, Icon, Section, snackbar, Text } from '@components/ui';
import {
  absencesText,
  attendanceTone,
} from '@features/AttendedClassesSchedule/attendanceText';
import { weekdayOf } from '@features/AttendedClassesSchedule/scheduleFormat';
import type {
  AttendedClassesSchedule,
  AttendedSubjectInfo,
} from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  absenceKey,
  absenceLimit,
  absentSlots,
  attendanceSummary,
  slotCount,
  startedToday,
} from '@root/modules/attendance/domain/attendance';
import { useAttendance } from '@root/modules/attendance/presentation/useAttendance';

import {
  Absences,
  CountLine,
  CountText,
  Square,
  SquareRow,
  Squares,
} from './AttendedSubject.styles';

/** Quadradinhos por linha: os 15 tempos de uma disciplina de 60 horas. */
const PER_ROW = 15;

type Props = {
  subject: AttendedSubjectInfo;
  /** As aulas da disciplina na semana. */
  meetings: AttendedClassesSchedule[];
  workload: number | null | undefined;
  /** A carga horária ainda está sendo buscada. */
  loading: boolean;
  now: Date;
  /** Abre as aulas recentes, para marcar ou desmarcar uma falta. */
  onOpen: () => void;
};

/**
 * As faltas: um quadradinho por tempo que cabe faltar, cheio nos que já se
 * foram. No dia da aula, a falta de hoje é um toque.
 */
export function AbsencesSection({
  subject: { id, name },
  meetings,
  workload,
  loading,
  now,
  onOpen,
}: Props) {
  const theme = useTheme();
  const { absences, keys, mark } = useAttendance();
  const key = subjectKey(id);
  const weekly = meetings.map(item => ({
    subjectId: key,
    weekday: weekdayOf(item),
    start: item.start_time_in_minutes,
    end: item.end_time_in_minutes,
  }));
  const summary = attendanceSummary(
    absentSlots(absences, key),
    absenceLimit(workload),
  );
  const slotsPerClass = Math.max(
    0,
    ...weekly.map(({ start, end }) => slotCount(start, end)),
  );
  const text = absencesText(summary, slotsPerClass, loading);
  const { used, limit, remaining } = summary;
  // no limite, a próxima falta já reprova: a cor não espera passar dele
  const alarming =
    attendanceTone(summary) === 'bad' || (used > 0 && remaining === 0);

  const today = startedToday(weekly, now);
  const missedToday =
    today.length > 0 && today.every(meeting => keys.has(absenceKey(meeting)));
  const markToday = async () => {
    for (const meeting of today) {
      if (await mark(meeting, !missedToday)) continue;
      snackbar.error('Não foi possível salvar a falta.', 'Tente de novo.');
      return;
    }
  };
  const onPress = () => {
    if (today.length) void markToday();
    else onOpen();
  };

  let action = { label: 'Marcar falta', said: `Marcar falta em ${name}` };
  if (missedToday)
    action = { label: 'Desfazer', said: 'Desfazer a falta de hoje' };
  else if (today.length)
    action = { label: 'Faltei hoje', said: `Faltei hoje em ${name}` };

  return (
    <Section
      title="Faltas"
      action={
        <Button
          variant="text"
          size="sm"
          icon="event_busy"
          label={action.label}
          accessibilityLabel={action.said}
          onPress={onPress}
        />
      }
    >
      <Absences
        accessibilityRole="button"
        accessibilityLabel={`Faltas: ${text}`}
        accessibilityHint="Abre as aulas recentes"
        onPress={onOpen}
        style={({ pressed }) => pressed && { opacity: 0.6 }}
      >
        {limit ? <Slots used={used} limit={limit} /> : null}
        <CountLine>
          <CountText>
            <Text
              variant="meta"
              tone={alarming ? 'bad' : 'muted'}
              weight={alarming ? 'semibold' : 'regular'}
              tabular
            >
              {text}
            </Text>
          </CountText>
          <Icon
            name="chevron_right"
            size={theme.sizes.icon.lg}
            color={theme.colors.inkMuted}
          />
        </CountLine>
      </Absences>
    </Section>
  );
}

function Slots({ used, limit }: { used: number; limit: number }) {
  const rows = Math.ceil(limit / PER_ROW);
  return (
    <Squares>
      {Array.from({ length: rows }, (_row, row) => (
        <SquareRow key={row}>
          {Array.from({ length: PER_ROW }, (_square, column) => {
            const slot = row * PER_ROW + column;
            const taken = slot < used ? 'missed' : 'free';
            return (
              <Square key={column} $state={slot < limit ? taken : 'none'} />
            );
          })}
        </SquareRow>
      ))}
    </Squares>
  );
}
