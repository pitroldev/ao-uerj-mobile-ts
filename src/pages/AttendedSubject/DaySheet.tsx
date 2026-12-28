import React, { useState } from 'react';
import { useTheme } from 'styled-components/native';

import {
  BottomSheet,
  Checkbox,
  ChipGroup,
  FilterChip,
  Icon,
  List,
  ListRow,
  Text,
} from '@components/ui';
import {
  dateLabel,
  minutesLabel,
  plural,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import type { EvaluationRequest } from '@features/Evaluations/EvaluationSheet';
import {
  createEvaluationId,
  useEvaluationActions,
} from '@features/Evaluations/useEvaluationActions';
import { useSheetExit } from '@hooks/useSheetExit';
import type {
  AttendedClassesSchedule,
  AttendedSubjectInfo,
} from '@root/modules/academics/domain/models';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import {
  absenceKey,
  fromIsoDate,
  type ClassMeeting,
} from '@root/modules/attendance/domain/attendance';
import {
  duplicateOf,
  EVALUATION_TYPES,
  isSettled,
  WORK_DEADLINE,
  type Evaluation,
  type EvaluationType,
  type GradesBySubject,
} from '@root/modules/evaluations/domain/evaluations';
import {
  dayMonthShort,
  TYPE_LABEL,
  whenText,
} from '@root/modules/evaluations/presentation/evaluationText';
import { evaluationRoom } from '@root/modules/evaluations/presentation/scheduleLookup';

import type { CalendarDay } from './calendarWeeks';
import { Hint, SheetRows } from './DaySheet.styles';
import { typeDone, typeName } from './dayText';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** O dia tocado no calendário. */
  day: CalendarDay;
  subject: AttendedSubjectInfo;
  schedule: readonly AttendedClassesSchedule[];
  grades: GradesBySubject;
  now: Date;
  /** As faltas marcadas agora (`absenceKey`). */
  absences: ReadonlySet<string>;
  onMark: (meeting: ClassMeeting, absent: boolean) => void;
  /** Abre a folha completa, com horário, lembretes e observação. */
  onEdit: (request: EvaluationRequest) => void;
};

/**
 * O dia tocado no calendário. Um dia que já passou, com mais de uma aula:
 * em quais o aluno faltou. Um dia que vem: o que tem nele, num toque.
 */
export function DaySheet({
  visible,
  onClose,
  day,
  onEdit,
  absences,
  onMark,
  ...rest
}: Props) {
  const { leave, onClosed } = useSheetExit(visible, onClose);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      title={dateLabel(fromIsoDate(day.date))}
    >
      {day.past ? (
        <Missed meetings={day.meetings} absences={absences} onMark={onMark} />
      ) : (
        <Planned
          day={day}
          leave={leave}
          onEdit={request => {
            void leave().then(() => onEdit(request));
          }}
          {...rest}
        />
      )}
    </BottomSheet>
  );
}

function Missed({
  meetings,
  absences,
  onMark,
}: { meetings: readonly ClassMeeting[] } & Pick<Props, 'absences' | 'onMark'>) {
  return (
    <>
      <Text tone="muted">Em quais aulas você faltou?</Text>
      <SheetRows>
        <List>
          {meetings.map(meeting => {
            const absent = absences.has(absenceKey(meeting));
            return (
              <ListRow
                key={absenceKey(meeting)}
                leading={<Checkbox checked={absent} />}
                title={`${minutesLabel(meeting.start)}–${minutesLabel(meeting.end)}`}
                titleWeight="regular"
                aside={plural(meeting.slots, 'tempo', 'tempos')}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: absent }}
                onPress={() => onMark(meeting, !absent)}
              />
            );
          })}
        </List>
      </SheetRows>
    </>
  );
}

function Planned({
  day,
  subject,
  schedule,
  grades,
  now,
  leave,
  onEdit,
}: { leave: () => Promise<void> } & Pick<
  Props,
  'day' | 'subject' | 'schedule' | 'grades' | 'now' | 'onEdit'
>) {
  const theme = useTheme();
  const { evaluations, defaults, defaultReminders, write, erase } =
    useEvaluationActions(now);
  // com as avaliações de antes, a folha não muda enquanto desce
  const [saving, setSaving] = useState<{
    type: EvaluationType;
    before: readonly Evaluation[];
  } | null>(null);
  const subjectId = subjectKey(subject.id);
  const { date, meetings } = day;
  const [current, ...others] = day.evaluations;

  // raro: uma prova e um trabalho no mesmo dia. Cada um abre a folha dele
  if (others.length)
    return (
      <List>
        {day.evaluations.map(evaluation => (
          <ListRow
            key={evaluation.id}
            leading={<Icon name="event" color={theme.colors.accent} />}
            title={typeName(evaluation.type)}
            subtitle={whenText(evaluation)}
            chevron
            accessibilityHint="Abre para editar"
            onPress={() => onEdit({ kind: 'edit', id: evaluation.id })}
          />
        ))}
      </List>
    );

  const start = meetings[0]?.start ?? null;
  /** A hora sem perguntar: a da aula, ou o fim do dia num trabalho. */
  const timeOf = (type: EvaluationType): number | null => {
    if (type === 'work') return WORK_DEADLINE;
    return current && current.type !== 'work' ? current.time : start;
  };
  const elsewhere = (type: EvaluationType): Evaluation | null =>
    duplicateOf(saving?.before ?? evaluations, {
      id: current?.id ?? null,
      subjectId,
      type,
    });

  const pick = async (type: EvaluationType) => {
    if (saving) return;
    if (current?.type === type) {
      await leave();
      return;
    }
    const time = timeOf(type);
    if (time === null) {
      // sem aula no dia, só o aluno sabe a hora
      onEdit(
        current
          ? { kind: 'edit', id: current.id }
          : { kind: 'new', subjectId, type, date },
      );
      return;
    }
    const moved = current ? null : elsewhere(type);
    const base = current ?? moved;
    const { earlyTime, dayTime } = defaults;
    const timing = { date, time, earlyTime, dayTime };
    const evaluation: Evaluation = base
      ? { ...base, type, date, time, done: false }
      : {
          ...timing,
          id: createEvaluationId(),
          subjectId,
          subjectName: subject.name,
          type,
          note: '',
          reminders: defaultReminders(timing),
          done: false,
        };
    setSaving({ type, before: evaluations });
    await write(
      evaluation,
      moved
        ? `${typeName(type)} mudou para ${dayMonthShort(date)}`
        : typeDone(type, 'anotad'),
      leave,
    );
    setSaving(null);
  };

  const types = EVALUATION_TYPES.filter(
    type => type === current?.type || !isSettled({ subjectId, type }, grades),
  );
  const hint = current
    ? { type: current.type, time: current.time }
    : { type: 'other' as const, time: start };
  const room =
    hint.time === null
      ? null
      : evaluationRoom(schedule, {
          subjectId,
          date,
          type: hint.type,
          time: hint.time,
        });

  return (
    <>
      <ChipGroup accessibilityLabel="O que tem neste dia">
        {types.map(type => {
          const other = elsewhere(type);
          const when = other && dayMonthShort(other.date);
          return (
            <FilterChip
              key={type}
              label={
                when ? `${TYPE_LABEL[type]} · em ${when}` : TYPE_LABEL[type]
              }
              selected={type === (saving ?? current)?.type}
              accessibilityLabel={
                when
                  ? `${TYPE_LABEL[type]}, anotada em ${when}. Mudar para este dia`
                  : undefined
              }
              onPress={() => {
                void pick(type);
              }}
            />
          );
        })}
      </ChipGroup>
      <Hint variant="meta" tone="muted" tabular>
        {hint.time === null
          ? 'Sem aula neste dia'
          : [whenText({ type: hint.type, time: hint.time }), room]
              .filter(Boolean)
              .join(' · ')}
      </Hint>
      {current ? (
        <SheetRows>
          <List>
            <ListRow
              leading={<Icon name="edit" color={theme.colors.accent} />}
              title="Horário, lembretes e observação"
              titleWeight="medium"
              onPress={() => onEdit({ kind: 'edit', id: current.id })}
            />
            <ListRow
              leading={<Icon name="delete" color={theme.status.bad.ink} />}
              title={
                <Text variant="body" weight="medium" tone="bad">
                  Apagar
                </Text>
              }
              accessibilityLabel={`Apagar ${typeName(current.type)}`}
              onPress={() => {
                void erase(current, typeDone(current.type, 'apagad'), leave);
              }}
            />
          </List>
        </SheetRows>
      ) : null}
    </>
  );
}
