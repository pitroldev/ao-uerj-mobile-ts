import React from 'react';
import { useWindowDimensions } from 'react-native';

import {
  formatGrade,
  GradeCell,
  Section,
  StatusLabel,
  Text,
} from '@components/ui';
import { gradeLabel, gradeSummary } from '@features/ClassGrades/finalExamText';
import type { Grade } from '@root/modules/academics/domain/models';
import { finalExamOutlook } from '@root/modules/academics/domain/rules/finalExam';

import { Column, Strip, Summary } from './AttendedSubject.styles';
import { GradeRuler } from './GradeRuler';
import { gradeStrip, type GradeColumn } from './gradeStrip';

/** Com a letra maior que isso, o resumo desce para a linha dele. */
const ROOMY_HEADER = 1.15;

/** As notas da disciplina e, se falta uma prova, quanto ela precisa valer. */
export function GradesSection({ grades }: { grades: Grade }) {
  const { fontScale } = useWindowDimensions();
  const outlook = finalExamOutlook(grades);
  const strip = gradeStrip(grades, outlook);
  if (!strip) return null;

  const { columns, ruler } = strip;
  const { label, tone } = gradeSummary(grades, outlook);
  const summary = <StatusLabel tone={tone} label={label} lines={2} />;
  const beside = fontScale <= ROOMY_HEADER;
  const known = columns.filter(({ needed }) => !needed);
  const said = [
    ...known.map(column => gradeLabel(column.label, column.value)),
    outlook.kind === 'final-exam'
      ? `média das provas ${formatGrade(outlook.average)}`
      : null,
  ];
  const cell = ({ label: name, value, needed }: GradeColumn) => (
    <Column key={name}>
      <GradeCell
        value={value}
        tone={needed ? tone : undefined}
        target={needed}
      />
      <Text variant="caption" tone="muted">
        {name}
      </Text>
    </Column>
  );
  // a régua fica entre o que o aluno tem e o que falta
  const missingFirst = columns[0].needed;
  const cut = missingFirst ? 1 : known.length;
  return (
    <Section title="Notas" note={beside ? summary : undefined}>
      {beside ? null : <Summary>{summary}</Summary>}
      <Strip accessible accessibilityLabel={said.filter(Boolean).join('. ')}>
        {columns.slice(0, cut).map(cell)}
        {ruler ? <GradeRuler {...ruler} tone={tone} /> : null}
        {columns.slice(cut).map(cell)}
      </Strip>
    </Section>
  );
}
