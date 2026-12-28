import React from 'react';

import { Section, snackbar, Text } from '@components/ui';
import {
  absencesText,
  attendanceTone,
  remainingText,
  usedText,
} from '@features/AttendedClassesSchedule/attendanceText';
import { weekdayOf } from '@features/AttendedClassesSchedule/scheduleFormat';
import type { EvaluationRequest } from '@features/Evaluations/EvaluationSheet';
import { useSheetRequest } from '@hooks/useSheetRequest';
import type {
  AttendedClassesSchedule,
  AttendedSubjectInfo,
} from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import { classCity } from '@root/modules/academics/domain/rules/term';
import {
  absenceLimit,
  absentSlots,
  attendanceSummary,
  slotCount,
  toIsoDate,
  type AttendanceSummary,
  type ClassMeeting,
} from '@root/modules/attendance/domain/attendance';
import { useAttendance } from '@root/modules/attendance/presentation/useAttendance';
import { useAcademicTerm } from '@root/modules/delivery/presentation/useAcademicTerm';
import type {
  Evaluation,
  GradesBySubject,
} from '@root/modules/evaluations/domain/evaluations';

import {
  AbsencesLine,
  FirstTime,
  Square,
  SquareRow,
  Squares,
} from './AttendedSubject.styles';
import { subjectCalendar, type CalendarDay } from './calendarWeeks';
import { DaySheet } from './DaySheet';
import { SubjectCalendar } from './SubjectCalendar';

/** Quadradinhos por linha: os 15 tempos de uma disciplina de 60 horas. */
const PER_ROW = 15;

type Props = {
  subject: AttendedSubjectInfo;
  /** As aulas da disciplina na semana, com as salas que valem. */
  meetings: AttendedClassesSchedule[];
  workload: number | null | undefined;
  /** A carga horária ainda está sendo buscada. */
  loading: boolean;
  now: Date;
  /** As provas e os trabalhos da disciplina, também os que já passaram. */
  evaluations: readonly Evaluation[];
  /** Só os que ainda vêm. */
  upcoming: readonly Evaluation[];
  grades: GradesBySubject;
  /** Abre as aulas recentes, com a regra dos 75%. */
  onOpen: () => void;
  onEvaluation: (request: EvaluationRequest) => void;
};

/**
 * As faltas: um quadradinho por tempo que cabe faltar, cheio nos que já se
 * foram, e o calendário do período. Tocar num dia que passou marca ou
 * desmarca a falta; num dia que vem, anota a prova ou o trabalho.
 */
export function AbsencesSection({
  subject,
  meetings,
  workload,
  loading,
  now,
  evaluations,
  upcoming,
  grades,
  onOpen,
  onEvaluation,
}: Props) {
  const { absences, keys, mark } = useAttendance();
  const term = useAcademicTerm(toIsoDate(now));
  const daySheet = useSheetRequest<CalendarDay>();
  const key = subjectKey(subject.id);
  const own = absences.filter(({ subjectId }) => subjectId === key);
  const classes = meetings.map(item => ({
    subjectId: key,
    weekday: weekdayOf(item),
    start: item.start_time_in_minutes,
    end: item.end_time_in_minutes,
    city: classCity(item.class.uerjLocation, item.class.id),
  }));
  const calendar = subjectCalendar({
    classes,
    term,
    now,
    absences: own,
    evaluations,
  });
  const summary = attendanceSummary(
    absentSlots(own, key),
    absenceLimit(workload),
  );
  const slotsPerClass = Math.max(
    0,
    ...classes.map(({ start, end }) => slotCount(start, end)),
  );

  const save = async (meeting: ClassMeeting, absent: boolean) => {
    if (await mark(meeting, absent)) return;
    snackbar.error('Não foi possível salvar a falta.', 'Tente de novo.');
  };
  const onDay = (day: CalendarDay) => {
    const [meeting, ...others] = day.meetings;
    if (day.past && !others.length) void save(meeting, !day.missed);
    else daySheet.open(day);
  };

  return (
    <>
      <Section title="Faltas" note={<Used summary={summary} />}>
        <Allowance
          summary={summary}
          slotsPerClass={slotsPerClass}
          loading={loading}
          onOpen={onOpen}
        />
        <SubjectCalendar
          calendar={calendar}
          upcoming={new Set(upcoming.map(({ id }) => id))}
          onDay={onDay}
        />
        {own.length || evaluations.length ? null : (
          <FirstTime variant="meta" tone="muted">
            Toque em um dia para marcar falta ou anotar prova.
          </FirstTime>
        )}
      </Section>
      {daySheet.request ? (
        <DaySheet
          key={`day-${daySheet.key}`}
          visible={daySheet.visible}
          onClose={daySheet.close}
          day={daySheet.request}
          subject={subject}
          schedule={meetings}
          grades={grades}
          now={now}
          absences={keys}
          onMark={(meeting, absent) => {
            void save(meeting, absent);
          }}
          onEdit={onEvaluation}
        />
      ) : null}
    </>
  );
}

/** "2 de 15 tempos" ao lado do título, com o número em destaque. */
function Used({ summary }: { summary: AttendanceSummary }) {
  const { used, limit } = summary;
  if (limit === null && !used) return null;
  return (
    <Text tone="muted" tabular importantForAccessibility="no">
      <Text weight="semibold" tabular>
        {used}
      </Text>
      {usedText(summary).slice(String(used).length)}
    </Text>
  );
}

/**
 * Os quadradinhos e, quando a folga pede atenção, o que ainda cabe. O toque
 * abre as aulas recentes e a regra.
 */
function Allowance({
  summary,
  slotsPerClass,
  loading,
  onOpen,
}: {
  summary: AttendanceSummary;
  slotsPerClass: number;
  loading: boolean;
  onOpen: () => void;
}) {
  const { used, limit, remaining, level } = summary;
  // no limite, a próxima falta já reprova: a cor não espera passar dele
  const alarming =
    attendanceTone(summary) === 'bad' || (used > 0 && remaining === 0);
  const tells = alarming || level === 'warn' || level === 'unknown';
  if (!limit && !tells) return null;
  return (
    <AbsencesLine
      accessibilityRole="button"
      accessibilityLabel={`Faltas: ${absencesText(summary, slotsPerClass, loading)}`}
      accessibilityHint="Abre as aulas recentes"
      onPress={onOpen}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      {limit ? <Slots used={used} limit={limit} /> : null}
      {tells ? (
        <Text
          variant="meta"
          tone={alarming ? 'bad' : 'muted'}
          weight={alarming ? 'semibold' : 'regular'}
          tabular
        >
          {remainingText(summary, slotsPerClass, loading)}
        </Text>
      ) : null}
    </AbsencesLine>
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
