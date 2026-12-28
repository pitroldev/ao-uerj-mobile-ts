import React from 'react';
import { StyleSheet } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import { IconButton, Notice, Text } from '@components/ui';
import type { CurriculumSubject } from '@root/modules/academics/domain/models';
import type { GeneratedSchedule } from '@root/modules/planning/domain/models';

import { plural } from '../../format';
import { ScheduleVisualizer } from '../../ScheduleVisualizer';

/** Uma disciplina escolhida que não entrou, e por quê. */
export type LeftOutItem = { subject: CurriculumSubject; text: string };

const Head = styled.View`
  flex-direction: row;
  align-items: center;
  /* as setas têm alvo de 48; o título fica na altura dos outros passos */
  margin: -11px -12px -11px 0px;
`;

const Title = styled(Text)`
  flex: 1;
`;

const Facts = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  column-gap: 18px;
  row-gap: 6px;
  margin-top: 14px;
`;

const LeftOutLine = styled(Text)`
  margin-top: 2px;
`;

/** "Grade 2" e as setas para a anterior e a próxima. */
export function ScheduleTitle({
  title,
  onPrevious,
  onNext,
}: {
  title: string;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { accent } = useTheme().colors;
  return (
    <Head>
      <Title
        variant="titleM"
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {title}
      </Title>
      <IconButton
        icon="chevron_left"
        color={accent}
        accessibilityLabel="Grade anterior"
        onPress={onPrevious}
      />
      <IconButton
        icon="chevron_right"
        color={accent}
        accessibilityLabel="Próxima grade"
        onPress={onNext}
      />
    </Head>
  );
}

/** As disciplinas que não entraram, com o motivo de cada uma. */
export function LeftOutNotice({ items }: { items: readonly LeftOutItem[] }) {
  if (!items.length) return null;
  return (
    <Notice tone="info" icon="info" style={styles.notice}>
      <Text variant="meta" weight="semibold">
        {items.length === 1 ? 'Ficou de fora' : 'Ficaram de fora'}
      </Text>
      {items.map(({ subject, text }) => (
        <LeftOutLine key={subject.id} variant="meta">
          {subject.name}: {text}
        </LeftOutLine>
      ))}
    </Notice>
  );
}

/** Um número da grade ("4 disciplinas"). */
function Fact({ value, label }: { value: number; label: string }) {
  return (
    <Text variant="meta" tone="muted">
      <Text variant="body" weight="semibold" tabular>
        {value}
      </Text>{' '}
      {label}
    </Text>
  );
}

/** Uma grade aberta: os números dela, a semana e a legenda das siglas. */
export function ScheduleView({
  schedule,
  acronyms,
  leftOut,
}: {
  schedule: GeneratedSchedule;
  acronyms: ReadonlyMap<string, string>;
  leftOut: readonly LeftOutItem[];
}) {
  const { schedule: grade, total_credits, total_week_days } = schedule;
  return (
    <>
      <Facts
        accessible
        accessibilityLabel={`${plural(
          grade.length,
          'disciplina',
          'disciplinas',
        )}, ${total_credits} créditos, ${plural(
          total_week_days,
          'dia',
          'dias',
        )} com aula`}
      >
        <Fact
          value={grade.length}
          label={grade.length === 1 ? 'disciplina' : 'disciplinas'}
        />
        <Fact value={total_credits} label="créditos" />
        <Fact
          value={total_week_days}
          label={total_week_days === 1 ? 'dia' : 'dias'}
        />
      </Facts>
      <LeftOutNotice items={leftOut} />
      <ScheduleVisualizer data={grade} acronyms={acronyms} />
    </>
  );
}

const styles = StyleSheet.create({
  notice: { marginTop: 16 },
});
