import React, { memo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';

import { Text } from '@components/ui';
import type { PartialRID } from '@root/modules/academics/domain/models';

import { labelSpots, queueShape, YOU } from '../queueShape';
import { plural } from '../ridText';

const HEIGHT = 18;
const MIDDLE = HEIGHT / 2;
/** A faixa das filas longas demais para uma bolinha por pessoa. */
const BAND = 5;
/** O primeiro da fila passa um pouco da borda do texto. */
const BLEED = 12;
/** Largura de uma letra da legenda, para os dois rótulos não se cobrirem. */
const LETTER = 7;

const YOU_LABEL = 'você';

const Drawing = styled.View`
  height: ${HEIGHT}px;
  margin: 0px -${BLEED}px;
`;

const Labels = styled.View<{ $height: number }>`
  min-height: ${({ $height }) => $height}px;
  margin-bottom: ${({ theme }) => theme.spacing.xxs}px;
`;

const Spot = styled(Text)`
  position: absolute;
  top: 0px;
`;

const dots = (centers: readonly number[], radius: number): string =>
  centers
    .map(
      x =>
        `M${(x - radius).toFixed(1)} ${MIDDLE}a${radius} ${radius} 0 1 0 ${
          radius * 2
        } 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0`,
    )
    .join('');

type Props = {
  subject: Pick<PartialRID, 'available' | 'requested' | 'position'>;
  /** A escala, em pessoas (`sharedLength`). */
  shared: number;
  tone: 'accent' | 'warn' | 'bad';
  /** Escreve "35 vagas" no traço e "você" no aluno. */
  labelled?: boolean;
};

/**
 * A fila da turma: uma bolinha por pedido, vazada nas vagas que sobram, o
 * traço na última vaga e o aluno no lugar dele. Só desenho: quem usa diz em
 * texto a posição e as vagas.
 */
export const Queue = memo(function Queue({
  subject,
  shared,
  tone,
  labelled = false,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const { ruleStrong, fieldBorder, ink, accent } = theme.colors;
  const color = tone === 'accent' ? accent : theme.status[tone].ink;
  const shape = width > 0 ? queueShape(subject, width, shared) : null;

  let labels: React.ReactNode = null;
  if (labelled) {
    const seats = plural(subject.available, 'vaga', 'vagas');
    const limitWidth = seats.length * LETTER * fontScale;
    const spots = shape
      ? labelSpots(shape, width, {
          limit: limitWidth,
          you: YOU_LABEL.length * LETTER * fontScale,
        })
      : null;
    labels = (
      <Labels $height={theme.typography.caption.lineHeight * fontScale}>
        {spots?.limit != null ? (
          <Spot
            variant="caption"
            tone="muted"
            align="right"
            style={{ left: spots.limit, width: limitWidth }}
          >
            {seats}
          </Spot>
        ) : null}
        {spots?.you != null ? (
          <Spot
            variant="caption"
            weight="semibold"
            color={color}
            style={{ left: spots.you }}
          >
            {YOU_LABEL}
          </Spot>
        ) : null}
      </Labels>
    );
  }

  return (
    <View
      testID="rid-queue"
      onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {labels}
      <Drawing>
        {shape ? (
          <Svg width={width + BLEED * 2} height={HEIGHT}>
            <G x={BLEED}>
              {shape.dot === null ? (
                <>
                  <Rect
                    y={MIDDLE - BAND / 2}
                    width={shape.requestedEnd}
                    height={BAND}
                    rx={BAND / 2}
                    fill={ruleStrong}
                  />
                  {shape.availableEnd > shape.requestedEnd ? (
                    <Rect
                      x={shape.requestedEnd}
                      y={MIDDLE - BAND / 2}
                      width={shape.availableEnd - shape.requestedEnd}
                      height={BAND}
                      rx={BAND / 2}
                      fill="none"
                      stroke={fieldBorder}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <Path d={dots(shape.people, shape.dot)} fill={ruleStrong} />
                  <Path
                    d={dots(shape.free, shape.dot)}
                    fill="none"
                    stroke={fieldBorder}
                  />
                </>
              )}
              {shape.limit === null ? null : (
                <Line
                  x1={shape.limit}
                  x2={shape.limit}
                  y1={1}
                  y2={HEIGHT - 1}
                  stroke={ink}
                  strokeWidth={1.5}
                />
              )}
              <Circle cx={shape.you} cy={MIDDLE} r={YOU} fill={color} />
            </G>
          </Svg>
        ) : null}
      </Drawing>
    </View>
  );
});
