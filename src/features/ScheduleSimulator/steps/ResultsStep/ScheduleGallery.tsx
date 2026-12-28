import React, { memo, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';

import { Card, Text } from '@components/ui';
import type { GeneratedSchedule } from '@root/modules/planning/domain/models';

import { planningDay, plural } from '../../format';
import {
  CAP_HEIGHT,
  frameHeight,
  galleryFrame,
  galleryLabel,
  miniature,
  type GalleryFrame,
  type MiniatureBlock,
} from './miniature';

/** Linha das letras dos dias, sobre as colunas. */
const DAYS_ROW = 20;
const CORNER = 4;
const FREE = 'livre';
/** Acima disto, uma grade por linha: a sigla não caberia na coluna do dia. */
const LARGE_FONT = 1.3;
/** Os textos do SVG acompanham a fonte do sistema até aqui. */
const MAX_SCALE = 1.6;

const Rows = styled.View`
  gap: ${({ theme }) => theme.spacing.md}px;
`;

const Row = styled.View`
  flex-direction: row;
  gap: ${({ theme }) => theme.spacing.md}px;
`;

/** O lugar de uma grade; o último fica vazio quando elas são ímpares. */
const Cell = styled.View`
  flex: 1;
`;

const Drawing = styled.View<{ $height: number }>`
  height: ${({ $height }) => $height}px;
`;

const Foot = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  column-gap: ${({ theme }) => theme.spacing.sm}px;
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;

/** Bloco com o canto superior direito reto, a assinatura do app. */
const blockPath = ({ x, y, width, height }: MiniatureBlock) => {
  // o fio de 1px fica inteiro dentro do bloco
  const left = x + 0.5;
  const top = y + 0.5;
  const right = x + width - 0.5;
  const bottom = y + height - 0.5;
  const r = Math.min(CORNER, height / 3);
  return `M${left + r} ${top}H${right}V${bottom - r}a${r} ${r} 0 0 1 ${-r} ${r}H${
    left + r
  }a${r} ${r} 0 0 1 ${-r} ${-r}V${top + r}a${r} ${r} 0 0 1 ${r} ${-r}z`;
};

type WeekProps = {
  schedule: GeneratedSchedule;
  frame: GalleryFrame;
  acronyms: ReadonlyMap<string, string>;
  scale: number;
};

/** A semana da grade: aulas na cor do turno e, em verde, o dia sem aula. */
const Week = memo(function Week({
  schedule,
  frame,
  acronyms,
  scale,
}: WeekProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const caption = theme.typography.caption.fontSize * scale;
  const top = Math.round(DAYS_ROW * scale);
  const height = Math.round(frameHeight(frame) * scale);
  const { good } = theme.status;
  const week =
    width > 0
      ? miniature(schedule.schedule, frame, acronyms, { width, height, scale })
      : null;

  return (
    <Drawing
      testID="schedule-week"
      $height={top + height}
      onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}
    >
      {week ? (
        <Svg width={width} height={top + height}>
          {week.columns.map(column => {
            const middle = column.x + column.width / 2;
            return (
              <G key={column.day}>
                <SvgText
                  x={middle}
                  y={caption}
                  fontSize={caption}
                  fontFamily={theme.fonts.medium}
                  fill={theme.colors.inkMuted}
                  textAnchor="middle"
                >
                  {planningDay(column.day).name.charAt(0)}
                </SvgText>
                <Rect
                  x={column.x}
                  y={top}
                  width={column.width}
                  height={height}
                  rx={CORNER}
                  fill={column.free ? good.bg : theme.colors.surfaceMuted}
                />
                {column.free ? (
                  <SvgText
                    x={middle}
                    y={top + height / 2}
                    // de lado, com o meio das letras no meio da coluna
                    dy={caption * 0.32}
                    transform={`rotate(-90 ${middle} ${top + height / 2})`}
                    fontSize={caption}
                    fontFamily={theme.fonts.semibold}
                    fill={good.ink}
                    textAnchor="middle"
                  >
                    {FREE}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
          <G y={top}>
            {week.blocks.map(block => {
              const tone = theme.shift[block.shift];
              return (
                <G key={block.key}>
                  <Path
                    d={blockPath(block)}
                    fill={tone.bg}
                    stroke={tone.line}
                    strokeWidth={theme.borders.hairline}
                  />
                  {block.labelSize ? (
                    <SvgText
                      x={block.x + block.width / 2}
                      y={
                        block.y +
                        (block.height + block.labelSize * CAP_HEIGHT) / 2
                      }
                      fontSize={block.labelSize}
                      fontFamily={theme.fonts.semibold}
                      fill={tone.ink}
                      textAnchor="middle"
                    >
                      {block.label}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
          </G>
        </Svg>
      ) : null}
    </Drawing>
  );
});

type Props = {
  schedules: readonly GeneratedSchedule[];
  /** A sigla de cada disciplina (`galleryAcronyms`). */
  acronyms: ReadonlyMap<string, string>;
  onOpen: (index: number) => void;
};

/**
 * As grades que empataram, lado a lado e na mesma escala de dias e horas: dá
 * para comparar sem abrir uma por uma. O toque abre a grade.
 */
export function ScheduleGallery({ schedules, acronyms, onOpen }: Props) {
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(Math.max(fontScale || 1, 1), MAX_SCALE);
  const perRow = fontScale > LARGE_FONT ? 1 : 2;
  const frame = galleryFrame(schedules);
  const rows = Array.from(
    { length: Math.ceil(schedules.length / perRow) },
    (_, row) => schedules.slice(row * perRow, (row + 1) * perRow),
  );

  return (
    <Rows accessibilityRole="list" accessibilityLabel="Grades geradas">
      {rows.map((row, rowIndex) => (
        <Row key={row[0].hash}>
          {row.map((schedule, column) => {
            const index = rowIndex * perRow + column;
            const title = `Grade ${index + 1}`;
            const short = schedule.total_week_days < 5;
            return (
              <Cell key={schedule.hash}>
                <Card
                  padding={10}
                  style={styles.card}
                  accessibilityLabel={galleryLabel(title, schedule)}
                  accessibilityHint="Abre a grade"
                  onPress={() => onOpen(index)}
                >
                  <Week
                    schedule={schedule}
                    frame={frame}
                    acronyms={acronyms}
                    scale={scale}
                  />
                  <Foot>
                    <Text variant="body" weight="semibold">
                      {title}
                    </Text>
                    <Text
                      variant="meta"
                      weight={short ? 'semibold' : undefined}
                      tone={short ? 'good' : 'muted'}
                    >
                      {plural(schedule.total_week_days, 'dia', 'dias')}
                    </Text>
                  </Foot>
                </Card>
              </Cell>
            );
          })}
          {row.length < perRow ? <Cell /> : null}
        </Row>
      ))}
    </Rows>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1 },
});
