import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from 'styled-components/native';

import { MiniCampusMap, NORTH_MARK } from '@features/CampusMap/MiniCampusMap';
import type { MeetingPin } from './meetingPoints';

/** Altura do desenho: o bastante para o encontro e a saída, sem empurrar o resto. */
const HEIGHT = 158;
const PIN_RADIUS = 10;
const LABEL_FONT = 12;
const LABEL_HEIGHT = 22;

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + 2 &&
  a.x + a.width + 2 > b.x &&
  a.y < b.y + b.height + 2 &&
  a.y + a.height + 2 > b.y;

/**
 * O ponto de encontro no desenho do Mapa, sem gestos: o encontro e, na volta,
 * a saída e o destino, com os números dos passos. Para explorar, "Ver no
 * Mapa" abre o Mapa.
 */
export function MeetingMap({
  pins,
  accessibilityLabel,
  connectPins = true,
}: {
  pins: readonly MeetingPin[];
  accessibilityLabel: string;
  /** A vista da saída marca os locais, sem sugerir uma travessia em linha reta. */
  connectPins?: boolean;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const text = {
    fontFamily: theme.fonts.semibold,
    fontSize: LABEL_FONT,
    textAnchor: 'middle' as const,
  };
  return (
    <MiniCampusMap
      height={HEIGHT}
      points={pins.map(pin => pin.point)}
      // um pino só: o bastante em volta para reconhecer o lugar
      padding={pins.length > 1 ? 34 : 70}
      image
      accessibilityLabel={accessibilityLabel}
    >
      {({ at, width, letters }) => {
        // os rótulos à direita do pino, ou à esquerda, sem cobrir outro
        // rótulo, a letra de um bloco nem o norte
        const placed: Box[] = [
          { x: width - NORTH_MARK.width, y: 0, ...NORTH_MARK },
          ...letters,
        ];
        const labels = pins.map(pin => {
          const [x, y] = at(pin.point);
          const labelWidth = pin.label.length * 6.6 + 14;
          const candidates = [
            { x: x + PIN_RADIUS + 6, y: y - LABEL_HEIGHT / 2 },
            { x: x - PIN_RADIUS - 6 - labelWidth, y: y - LABEL_HEIGHT / 2 },
            { x: x + PIN_RADIUS + 6, y: y - LABEL_HEIGHT / 2 - 24 },
            {
              x: x - PIN_RADIUS - 6 - labelWidth,
              y: y - LABEL_HEIGHT / 2 + 24,
            },
          ].map(spot => ({
            x: Math.max(4, Math.min(width - labelWidth - 4, spot.x)),
            y: Math.max(4, Math.min(HEIGHT - LABEL_HEIGHT - 4, spot.y)),
            width: labelWidth,
            height: LABEL_HEIGHT,
          }));
          const pinBox = {
            x: x - PIN_RADIUS,
            y: y - PIN_RADIUS,
            width: PIN_RADIUS * 2,
            height: PIN_RADIUS * 2,
          };
          const box =
            candidates.find(
              candidate =>
                !overlaps(candidate, pinBox) &&
                !placed.some(other => overlaps(candidate, other)),
            ) ?? candidates[0];
          placed.push(box, pinBox);
          return { pin, x, y, box };
        });
        return (
          <Svg
            width={width}
            height={HEIGHT}
            pointerEvents="none"
            style={styles.pins}
          >
            {connectPins && pins.length > 1 ? (
              <Path
                d={labels
                  .map(({ x, y }, i) => `${i ? 'L' : 'M'}${x} ${y}`)
                  .join(' ')}
                fill="none"
                stroke={c.accent}
                strokeWidth={2.5}
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {labels.map(({ pin, x, y, box }) => (
              <G key={pin.key}>
                <Rect
                  x={box.x}
                  y={box.y}
                  width={box.width}
                  height={box.height}
                  rx={4}
                  fill={c.surface}
                  fillOpacity={0.94}
                  stroke={c.rule}
                  strokeWidth={1}
                />
                <SvgText
                  x={box.x + box.width / 2}
                  y={box.y + 15}
                  {...text}
                  fill={c.ink}
                >
                  {pin.label}
                </SvgText>
                <Circle
                  cx={x}
                  cy={y}
                  r={PIN_RADIUS}
                  fill={pin.key === 'station' ? theme.status.good.ink : c.fill}
                  stroke={c.surface}
                  strokeWidth={2}
                />
                {pin.number ? (
                  <SvgText
                    x={x}
                    y={y + 4}
                    {...text}
                    fontSize={11}
                    fill={c.onFill}
                  >
                    {pin.number}
                  </SvgText>
                ) : (
                  <Circle cx={x} cy={y} r={3.5} fill={c.onFill} />
                )}
              </G>
            ))}
          </Svg>
        );
      }}
    </MiniCampusMap>
  );
}

const styles = StyleSheet.create({
  pins: { position: 'absolute', left: 0, top: 0 },
});
