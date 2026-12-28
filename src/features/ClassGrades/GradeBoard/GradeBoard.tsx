import React, { useCallback, useMemo, useState } from 'react';
import {
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useTheme, type DefaultTheme } from 'styled-components/native';

import {
  Button,
  formatGrade,
  GradeCell,
  Section,
  StatusLabel,
  Table,
  TableRow,
  Text,
  type TableColumn,
} from '@components/ui';
import type { ClassGrade } from '@root/modules/academics/domain/models';
import {
  finalExamOutlook,
  type FinalExamOutlook,
} from '@root/modules/academics/domain/rules/finalExam';
import { subjectKey } from '@root/modules/academics/domain/rules/subjectId';
import type {
  Evaluation,
  ExamType,
} from '@root/modules/evaluations/domain/evaluations';
import {
  dayMonth,
  longDate,
} from '@root/modules/evaluations/presentation/evaluationText';

import { FinalExamSheet } from '../FinalExamSheet';
import { AnnotateCell, DateCell, dateCellWidth, DateSwatch } from './DateCell';
import {
  formatTenth,
  gradeLabel,
  gradeSummary,
  isGrade,
} from '../finalExamText';
import {
  GradeSlot,
  GradeStrip,
  Legend,
  LegendItem,
  NameCell,
  SimulateButton,
  TargetSwatch,
} from './GradeBoard.styles';

type Props = {
  data: ClassGrade[];
  /**
   * Período exibido no cabeçalho ("2026.2"): rótulo da tabela e, na
   * simulação, a tentativa do histórico que é a deste quadro.
   */
  period?: string;
  /**
   * Provas anotadas pelo aluno: enquanto a nota não sai, a célula mostra a
   * data, tracejada.
   */
  evaluations?: readonly Evaluation[];
  /** Toque numa célula vazia (ou na PF necessária): anota a data da prova. */
  onAnnotate?: (subjectId: string, type: ExamType) => void;
  /** Toque numa data anotada: abre a avaliação. */
  onEvaluationPress?: (evaluation: Evaluation) => void;
};

const GRADE_KEYS = [
  ['p1', 'P1'],
  ['p2', 'P2'],
  ['pf', 'PF'],
  ['result', 'Média'],
] as const;

const EXAM_OF = { p1: 'P1', p2: 'P2', pf: 'PF' } as const;
const EXAM_KEYS = ['p1', 'p2', 'pf'] as const;
type ExamKey = (typeof EXAM_KEYS)[number];

/** Sem PF pela frente: a data anotada dela não vale mais. */
const NO_FINAL_EXAM = new Set<FinalExamOutlook['kind']>([
  'exempt',
  'no-final-exam',
  'final-exam-done',
  'published',
]);

const NO_EVALUATIONS: readonly Evaluation[] = [];

/** Largura das colunas de nota no tamanho de fonte padrão (".gt", 45px). */
const BASE_GRADE_COLUMN = 45;
/** Vão entre duas datas vizinhas (P1 e P2 da mesma disciplina). */
const DATE_GAP = 4;
/** Respiro entre o nome e a primeira nota (padding da 1ª célula da `Table`). */
const NAME_GAP = 8;
/** Colunas da linha empilhada: uma só, com o nome e as notas embaixo. */
const STACKED_COLUMNS: TableColumn[] = [{ key: 'name', label: 'Disciplina' }];

/**
 * Largura das colunas P1/P2/PF/Média no tamanho de fonte do sistema. Cabe a
 * nota mais larga ("10,0": ~2,2em do `callout` mais o padding 6+6 da célula)
 * e o cabeçalho "Média" (~2,9em do `caption`) sem quebrar no meio da palavra.
 */
function gradeColumnWidth(theme: DefaultTheme, fontScale: number): number {
  const cell = 2.25 * theme.typography.callout.fontSize * fontScale + 12;
  const header = 3 * theme.typography.caption.fontSize * fontScale;
  return Math.max(BASE_GRADE_COLUMN, Math.ceil(Math.max(cell, header)));
}

/**
 * Largura de cada coluna de nota. A data anotada é mais larga que a nota, e só
 * a coluna que tem uma cresce. Enquanto a PF está vazia, o espaço sai dela, e
 * o nome da disciplina não encolhe.
 */
function columnWidths(
  theme: DefaultTheme,
  fontScale: number,
  dated: ReadonlySet<ExamKey>,
  emptyFinalExam: boolean,
): Record<(typeof GRADE_KEYS)[number][0], number> {
  const grade = gradeColumnWidth(theme, fontScale);
  const date = dateCellWidth(theme, fontScale) + DATE_GAP;
  const extra = (key: ExamKey) =>
    dated.has(key) ? Math.max(0, date - grade) : 0;
  return {
    p1: grade + extra('p1'),
    p2: grade + extra('p2'),
    pf: emptyFinalExam
      ? grade - extra('p1') - extra('p2')
      : grade + extra('pf'),
    result: grade,
  };
}

/**
 * Espaço mínimo do nome da disciplina (~7em do `callout`, o bastante para
 * "Combinatória" numa linha). Abaixo disso as notas descem para baixo do nome.
 */
function minNameWidth(theme: DefaultTheme, fontScale: number): number {
  return 7 * theme.typography.callout.fontSize * fontScale;
}

/** Situações em que a folha de simulação tem uma média para mostrar. */
const SIMULATED = new Set<FinalExamOutlook['kind']>([
  'final-exam',
  'exempt',
  'no-final-exam',
  'final-exam-done',
  'published',
]);

const NO_ROWS: ClassGrade[] = [];

/**
 * Quadro de notas do período: tabela de fios P1, P2, PF e Média com a célula
 * tingida pela saúde e, abaixo do nome, um rótulo, para que a cor nunca seja
 * o único sinal. O rótulo diz o que falta para passar por nota, pela regra
 * do regime de créditos ("Precisa de 4,2 na PF", "Dispensado da PF"), e a PF
 * necessária aparece tracejada na coluna dela. Sem o que dizer, fica a saúde
 * da última nota ("Bom na P1"). "Simular PF e CR" abre a folha da simulação.
 *
 * As colunas de nota crescem com o tamanho de fonte do sistema. Quando isso
 * espremeria o nome (fonte grande ou tela estreita), cada linha passa a
 * mostrar as notas embaixo do nome, com o rótulo de cada uma.
 */
export const GradeBoard = React.memo(function GradeBoard({
  data,
  period,
  evaluations = NO_EVALUATIONS,
  onAnnotate,
  onEvaluationPress,
}: Props) {
  const rows = data ?? NO_ROWS;
  const theme = useTheme();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const [simulating, setSimulating] = useState(false);
  const outlooks = useMemo(
    () => rows.map(item => finalExamOutlook(item.grades)),
    [rows],
  );
  const hasTarget = outlooks.some(outlook => outlook.kind === 'final-exam');
  const canSimulate = outlooks.some(outlook => SIMULATED.has(outlook.kind));
  const interactive = Boolean(onAnnotate || onEvaluationPress);

  /** A data anotada que a célula mostra: só enquanto a nota não sai. */
  const dateOf = (
    item: ClassGrade,
    outlook: FinalExamOutlook,
    key: ExamKey,
  ): Evaluation | null => {
    if (isGrade(item.grades[key])) return null;
    if (key === 'pf' && NO_FINAL_EXAM.has(outlook.kind)) return null;
    const subjectId = subjectKey(item.id);
    return (
      evaluations.find(
        evaluation =>
          evaluation.subjectId === subjectId &&
          evaluation.type === EXAM_OF[key],
      ) ?? null
    );
  };
  const dated = new Set(
    EXAM_KEYS.filter(key =>
      rows.some((item, index) => dateOf(item, outlooks[index], key)),
    ),
  );
  const hasDates = dated.size > 0;
  const emptyFinalExam =
    !hasTarget &&
    !dated.has('pf') &&
    !rows.some(item => isGrade(item.grades.pf));

  const scale = fontScale || 1;
  const widths = columnWidths(theme, scale, dated, emptyFinalExam);
  const tableWidth = measuredWidth ?? windowWidth - 2 * theme.layout.gutter;
  const nameWidth =
    tableWidth - (widths.p1 + widths.p2 + widths.pf + widths.result) - NAME_GAP;
  const stacked = nameWidth < minNameWidth(theme, scale);

  const columns: TableColumn[] = stacked
    ? STACKED_COLUMNS
    : [
        { key: 'name', label: 'Disciplina' },
        ...GRADE_KEYS.map(([key, label]) => ({
          key,
          label,
          width: widths[key],
          align: 'center' as const,
        })),
      ];

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width > 0) setMeasuredWidth(width);
  }, []);

  return (
    <Section title="Notas">
      <View onLayout={onLayout}>
        <Table
          columns={columns}
          hideHeader={stacked}
          accessibilityLabel={
            period ? `Notas do período ${period}` : 'Notas do período'
          }
        >
          {rows.map((item, index) => {
            const { grades, id, name } = item;
            const outlook = outlooks[index];
            const { label: summary, tone } = gradeSummary(grades, outlook);
            const needed =
              outlook.kind === 'final-exam' ? outlook.needed : null;
            const values = GRADE_KEYS.map(([key, label]) => {
              if (key === 'pf' && needed !== null) {
                return `PF necessária ${formatTenth(needed)}`;
              }
              return `${label} ${
                isGrade(grades[key]) ? formatGrade(grades[key]) : 'sem nota'
              }`;
            }).join(', ');
            const subjectId = subjectKey(id);
            // com células tocáveis, cada uma é lida sozinha (a linha não agrupa)
            const nameCell = (
              <NameCell
                key="name"
                accessible={interactive || undefined}
                accessibilityLabel={
                  interactive ? `${name}. ${summary}` : undefined
                }
              >
                <Text weight="medium">{name}</Text>
                <StatusLabel tone={tone} label={summary} lines={3} />
              </NameCell>
            );
            const cellFor = (
              key: (typeof GRADE_KEYS)[number][0],
              label: string,
            ) => {
              const value = isGrade(grades[key]) ? grades[key] : null;
              const spoken = interactive ? gradeLabel(label, value) : undefined;
              if (key === 'result')
                return (
                  <GradeCell
                    key={key}
                    value={value}
                    accessibilityLabel={spoken}
                  />
                );
              const annotated = dateOf(item, outlook, key);
              if (annotated)
                return (
                  <DateCell
                    key={key}
                    label={dayMonth(annotated.date)}
                    accessibilityLabel={`${label} de ${name} anotada para ${longDate(
                      annotated.date,
                    )}`}
                    onPress={
                      onEvaluationPress
                        ? () => onEvaluationPress(annotated)
                        : undefined
                    }
                  />
                );
              if (key === 'pf' && needed !== null) {
                const neededText = `PF necessária ${formatTenth(needed)}`;
                const target = (
                  <GradeCell
                    key={key}
                    value={needed}
                    tone="neutral"
                    target
                    accessibilityLabel={neededText}
                  />
                );
                return onAnnotate ? (
                  <AnnotateCell
                    key={key}
                    accessibilityLabel={`${neededText}. Anotar a data da PF de ${name}`}
                    onPress={() => onAnnotate(subjectId, 'PF')}
                  >
                    {target}
                  </AnnotateCell>
                ) : (
                  target
                );
              }
              if (value === null && key !== 'pf' && onAnnotate)
                return (
                  <AnnotateCell
                    key={key}
                    accessibilityLabel={`${label} sem nota. Anotar a data da ${label} de ${name}`}
                    onPress={() => onAnnotate(subjectId, EXAM_OF[key])}
                  >
                    <GradeCell value={null} />
                  </AnnotateCell>
                );
              return (
                <GradeCell
                  key={key}
                  value={value}
                  accessibilityLabel={spoken}
                />
              );
            };
            const cells = GRADE_KEYS.map(([key, label]) => {
              const cell = cellFor(key, label);
              return stacked ? (
                <GradeSlot key={key} $width={widths[key]}>
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {label}
                  </Text>
                  {cell}
                </GradeSlot>
              ) : (
                cell
              );
            });
            return (
              <TableRow
                key={id}
                accessibilityLabel={
                  interactive ? undefined : `${name}: ${values}. ${summary}`
                }
              >
                {stacked ? (
                  <View>
                    {nameCell}
                    <GradeStrip>{cells}</GradeStrip>
                  </View>
                ) : (
                  [nameCell, ...cells]
                )}
              </TableRow>
            );
          })}
        </Table>
      </View>
      <Legend>
        <StatusLabel muted tone="good" label="Bom: 7 ou mais" />
        <StatusLabel muted tone="warn" label="Atenção: 5 a 6,9" />
        <StatusLabel muted tone="bad" label="Crítico: abaixo de 5" />
        {hasTarget ? (
          <LegendItem>
            <TargetSwatch />
            <Text variant="caption" weight="regular" tone="muted">
              Necessária na PF
            </Text>
          </LegendItem>
        ) : null}
        {hasDates ? (
          <LegendItem>
            <DateSwatch />
            <Text variant="caption" weight="regular" tone="muted">
              Data anotada por você, até a nota sair
            </Text>
          </LegendItem>
        ) : null}
      </Legend>
      {canSimulate ? (
        <>
          <SimulateButton>
            <Button
              variant="outline"
              icon="tune"
              label="Simular PF e CR"
              block
              onPress={() => setSimulating(true)}
            />
          </SimulateButton>
          <FinalExamSheet
            visible={simulating}
            onClose={() => setSimulating(false)}
            data={rows}
            period={period}
          />
        </>
      ) : null}
    </Section>
  );
});
