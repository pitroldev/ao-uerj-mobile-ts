import React from 'react';
import { useWindowDimensions, type DimensionValue } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';

import { healthTone, Text, toneColors, type UiTone } from '@components/ui';
import { numberToColor } from '@utils/numberToColor';

const TRACK = 2;
const DOT = 12;
const RING = 14;
/** Com as duas notas quase iguais, o anel abre em volta do ponto. */
const WIDE_RING = 22;
const TOUCHING = 0.7;
/** O rótulo é centralizado no traço: a caixa dele só precisa sobrar. */
const CAPTION = 160;

const at = (grade: number): DimensionValue => `${grade * 10}%`;

const Root = styled.View`
  flex: 1;
`;

/** De 0 a 10, com meia bolinha de folga em cada ponta. */
const Scale = styled.View<{ $height: number }>`
  height: ${({ $height }) => $height}px;
  margin: 0px ${DOT / 2}px;
`;

const Track = styled.View`
  position: absolute;
  left: 0px;
  right: 0px;
  top: 50%;
  height: ${TRACK}px;
  margin-top: -${TRACK / 2}px;
  background-color: ${({ theme }) => theme.colors.surfaceStrong};
`;

const Link = styled(Track)`
  right: auto;
  background-color: ${({ theme }) => theme.colors.accentLine};
`;

const Goal = styled.View`
  position: absolute;
  top: 0px;
  width: ${CAPTION}px;
  margin-left: -${CAPTION / 2}px;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`;

const Mark = styled.View<{ $size: number }>`
  position: absolute;
  top: 50%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  margin-top: -${({ $size }) => $size / 2}px;
  margin-left: -${({ $size }) => $size / 2}px;
  border-radius: ${({ $size }) => $size / 2}px;
`;

/**
 * A distância entre a nota que o aluno tem (cheia) e a que falta (vazada),
 * com a média que as duas precisam dar tracejada no meio.
 */
export function GradeRuler({
  have,
  need,
  goal,
  tone,
}: {
  have: number;
  need: number;
  goal: number;
  /** O tom da nota que falta. */
  tone: UiTone;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  // a altura das células de nota ao lado, que crescem com a letra do sistema
  const height = Math.max(
    theme.sizes.gradeCell.height,
    theme.typography.callout.lineHeight * (fontScale || 1),
  );
  const touching = Math.abs(have - need) < TOUCHING;
  return (
    <Root>
      <Scale $height={height}>
        <Track />
        <Link
          style={{
            left: at(Math.min(have, need)),
            width: at(Math.abs(have - need)),
          }}
        />
        <Goal style={{ left: at(goal) }}>
          <Svg width={1} height={height}>
            <Line
              x1={0.5}
              x2={0.5}
              y1={0}
              y2={height}
              stroke={theme.colors.fieldBorder}
              strokeDasharray="3 3"
            />
          </Svg>
          <Text variant="caption" tone="muted">{`média ${goal}`}</Text>
        </Goal>
        <Mark
          $size={touching ? WIDE_RING : RING}
          style={{
            left: at(need),
            borderWidth: theme.borders.focus,
            borderColor: toneColors(theme, tone).ink,
            backgroundColor: theme.colors.background,
          }}
        />
        <Mark
          $size={DOT}
          style={{
            left: at(have),
            backgroundColor: toneColors(theme, healthTone(numberToColor(have)))
              .ink,
          }}
        />
      </Scale>
    </Root>
  );
}
