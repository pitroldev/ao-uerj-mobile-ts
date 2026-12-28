import React, { memo } from 'react';

import { formatGrade, ListRow, Tag, Text } from '@components/ui';
import type {
  SubjectMatch,
  SubjectStanding,
  TextRange,
} from '@root/modules/academics/domain/rules/subjectSearch';

import { plural } from '../subjectFormat';

/** O texto com o que a busca achou em destaque. */
function Highlighted({
  text,
  ranges,
  variant,
}: {
  text: string;
  ranges: readonly TextRange[];
  variant: 'body' | 'meta';
}) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    parts.push(
      text.slice(at, start),
      <Text key={start} variant={variant} weight="semibold" tone="accent">
        {text.slice(start, end)}
      </Text>,
    );
    at = end;
  }
  return (
    <>
      {parts}
      {text.slice(at)}
    </>
  );
}

function standingText(standing: SubjectStanding): string | null {
  switch (standing.kind) {
    case 'taking':
      return 'Cursando';
    case 'missing':
      return 'Falta';
    case 'elective':
      return 'Eletiva';
    case 'done':
      if (standing.exempt) return 'Isenta';
      return standing.grade === null
        ? 'Feita'
        : `Feita · ${formatGrade(standing.grade)}`;
    default:
      return null;
  }
}

const TONE = {
  taking: 'accent',
  missing: 'neutral',
  elective: 'neutral',
  open: 'neutral',
  done: 'good',
} as const;

type Props = { match: SubjectMatch; onOpen: (subjectId: string) => void };

/** Uma disciplina achada: o nome, de onde ela é e se o aluno já a fez. */
export const MatchRow = memo(function MatchRow({ match, onOpen }: Props) {
  const { subject, name, id } = match;
  const { period, credits, standing } = subject;
  const status = standingText(standing);
  const detail = period
    ? `${period}º período`
    : credits
      ? plural(credits, 'crédito', 'créditos')
      : null;
  return (
    <ListRow
      divider={false}
      title={
        <Text variant="body" weight="medium">
          <Highlighted text={subject.name} ranges={name} variant="body" />
        </Text>
      }
      subtitle={
        <>
          <Highlighted text={subject.id} ranges={id} variant="meta" />
          {detail ? ` · ${detail}` : null}
        </>
      }
      trailing={
        status ? (
          <Tag
            label={status}
            tone={TONE[standing.kind]}
            dashed={standing.kind === 'missing'}
            style={{ alignSelf: 'center' }}
          />
        ) : null
      }
      chevron
      onPress={() => onOpen(subject.id)}
      accessibilityLabel={[subject.name, subject.id, detail, status]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Abre os detalhes da disciplina"
    />
  );
});
