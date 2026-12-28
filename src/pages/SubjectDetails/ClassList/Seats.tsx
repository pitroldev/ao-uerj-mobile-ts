import React, { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from 'styled-components/native';

const PER_ROW = 20;
const WIDTH = 12;
const HEIGHT = 12;
const GAP = 4;
/** O encosto é mais redondo que o assento. */
const TOP = 4;
const BOTTOM = 2;

const FULL_ROW = PER_ROW * (WIDTH + GAP) - GAP;
/** Num tablet a fileira para de crescer, em vez de virar bloco. */
const MAX_WIDTH = 420;

function seat(index: number): string {
  const x = (index % PER_ROW) * (WIDTH + GAP);
  const y = Math.floor(index / PER_ROW) * (HEIGHT + GAP);
  return (
    `M${x} ${y + TOP}a${TOP} ${TOP} 0 0 1 ${TOP}-${TOP}h${WIDTH - 2 * TOP}` +
    `a${TOP} ${TOP} 0 0 1 ${TOP} ${TOP}v${HEIGHT - TOP - BOTTOM}` +
    `a${BOTTOM} ${BOTTOM} 0 0 1-${BOTTOM} ${BOTTOM}h-${WIDTH - 2 * BOTTOM}` +
    `a${BOTTOM} ${BOTTOM} 0 0 1-${BOTTOM}-${BOTTOM}z`
  );
}

const seats = (from: number, to: number): string => {
  let path = '';
  for (let index = from; index < to; index += 1) path += seat(index);
  return path;
};

/** Uma cadeira por lugar: as ocupadas em cinza, as livres em verde. */
export const Seats = memo(function Seats({
  taken,
  total,
}: {
  taken: number;
  total: number;
}) {
  const theme = useTheme();
  const height = Math.ceil(total / PER_ROW) * (HEIGHT + GAP) - GAP;
  return (
    <Svg
      viewBox={`0 0 ${FULL_ROW} ${height}`}
      // a altura arredondada para o pixel não pode afastar a fileira do texto
      preserveAspectRatio="none"
      style={{
        width: '100%',
        maxWidth: MAX_WIDTH,
        aspectRatio: FULL_ROW / height,
      }}
    >
      {taken > 0 ? (
        <Path d={seats(0, taken)} fill={theme.colors.ruleStrong} />
      ) : null}
      {taken < total ? (
        <Path d={seats(taken, total)} fill={theme.status.good.ink} />
      ) : null}
    </Svg>
  );
});
