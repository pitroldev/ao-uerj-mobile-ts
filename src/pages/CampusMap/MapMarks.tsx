import React, { useMemo } from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import { HaloText, MapGlyph } from '@features/CampusMap/MapText';
import type { Bounds } from '@root/modules/campus-map/domain/types';
import {
  FLAG_HEIGHT,
  FLAG_TAIL,
  GLYPH_SIZE,
  LETTER_SIZE,
  PIN_SIZE,
  placeMarks,
  STOP_SIZE,
  type MapMark,
  type PlacedMark,
  type StreetLabel,
} from '@features/CampusMap/placeMarks';
import type { LiveCamera } from './useMapCamera';

/** O selo de um aviso, no canto do ícone. */
const BADGE_SIZE = 16;
/** A folga em volta de um marcador, para o contorno claro não ser cortado. */
const HALO = 4;

/** Quanto o ícone ocupa em volta do ponto; o resto é o nome. */
const sideOf = (kind: MapMark['kind']) =>
  kind === 'letter'
    ? LETTER_SIZE
    : kind === 'pin'
      ? PIN_SIZE
      : kind === 'stop'
        ? STOP_SIZE
        : 0;

/** A placa da sala: o canto cortado do app e a ponta em (0, 0). */
function flagPath(width: number, below = false) {
  const half = width / 2,
    r = 8;
  if (below) {
    const top = FLAG_TAIL,
      base = top + FLAG_HEIGHT;
    return `M0 0L6 ${top}H${half}V${base - r}a${r} ${r} 0 0 1 ${-r} ${r}H${r - half}a${r} ${r} 0 0 1 ${-r} ${-r}V${top + r}a${r} ${r} 0 0 1 ${r} ${-r}H-6Z`;
  }
  const base = -FLAG_TAIL,
    top = base - FLAG_HEIGHT;
  return `M0 0L-6 ${base}H${r - half}a${r} ${r} 0 0 1 ${-r} ${-r}V${top + r}a${r} ${r} 0 0 1 ${r} ${-r}H${half}V${base - r}a${r} ${r} 0 0 1 ${-r} ${r}H6Z`;
}

/** O desenho de um marcador, com o ponto dele em (0, 0). */
function MarkDrawing({ mark, label }: Pick<PlacedMark, 'mark' | 'label'>) {
  const theme = useTheme(),
    c = theme.colors;
  const palette = theme.campusMap;
  const { kind, selected, icon, badge } = mark;
  const side = sideOf(kind);
  const badgeAt = side / 2 - 1;
  if (kind === 'flag')
    return label ? (
      <>
        <Path
          d={flagPath(label.width, mark.below)}
          fill={selected ? c.fill : c.surface}
          stroke={selected ? c.onFill : c.accent}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <SvgText
          y={label.y + 5}
          fontFamily={theme.fonts.semibold}
          fontSize={14}
          textAnchor="middle"
          fill={selected ? c.onFill : c.accent}
        >
          {mark.label}
        </SvgText>
      </>
    ) : null;
  return (
    <>
      {kind === 'building' ? (
        label ? (
          <>
            {icon ? (
              <MapGlyph
                name={icon}
                x={0}
                y={label.y - 7}
                size={GLYPH_SIZE}
                color={selected ? c.accent : c.inkMuted}
              />
            ) : null}
            <HaloText
              x={0}
              y={label.y + (icon ? 8 : 0)}
              size={11}
              color={selected ? c.accent : c.ink}
              halo={palette.roof}
            >
              {mark.label}
            </HaloText>
          </>
        ) : null
      ) : kind === 'letter' ? (
        selected ? (
          <>
            <Circle r={side / 2} fill={c.fill} />
            <SvgText
              y={5}
              fontFamily={theme.fonts.bold}
              fontSize={14}
              textAnchor="middle"
              fill={c.onFill}
            >
              {mark.label}
            </SvgText>
          </>
        ) : (
          <HaloText x={0} y={0} size={15} color={c.accent} halo={palette.roof}>
            {mark.label}
          </HaloText>
        )
      ) : (
        <>
          {kind === 'pin' ? (
            <Circle
              r={side / 2 - 0.75}
              fill={selected ? c.fill : c.surface}
              stroke={selected ? c.onFill : c.ruleStrong}
              strokeWidth={1}
            />
          ) : (
            <Rect
              x={-side / 2 + 0.5}
              y={-side / 2 + 0.5}
              width={side - 1}
              height={side - 1}
              rx={4}
              fill={selected ? c.fill : c.surface}
              stroke={selected ? c.onFill : c.accent}
              strokeWidth={1}
            />
          )}
          {icon ? (
            <MapGlyph
              name={icon}
              x={0}
              y={0}
              size={kind === 'pin' ? 15 : 11}
              color={selected ? c.onFill : c.accent}
            />
          ) : null}
          {label ? (
            <HaloText
              x={label.x}
              y={label.y}
              size={11}
              color={selected ? c.accent : c.ink}
              halo={palette.ground}
            >
              {mark.label}
            </HaloText>
          ) : null}
        </>
      )}
      {badge ? (
        <>
          <Circle
            cx={badgeAt}
            cy={-badgeAt}
            r={BADGE_SIZE / 2}
            fill={badge.good ? c.fill : theme.status.bad.ink}
            stroke={c.surface}
            strokeWidth={1.5}
          />
          <MapGlyph
            name={badge.icon}
            x={badgeAt}
            y={-badgeAt}
            size={10}
            color={badge.good ? c.onFill : c.surface}
          />
        </>
      ) : null}
    </>
  );
}

/** Até onde o desenho de um marcador vai, a partir do ponto dele. */
function extent({ mark, label }: PlacedMark) {
  const half = sideOf(mark.kind) / 2 + (mark.badge ? BADGE_SIZE / 2 : 0);
  const boxes = label
    ? [
        [-half, -half, half, half],
        [
          label.x - label.width / 2,
          label.y - label.height / 2,
          label.x + label.width / 2,
          label.y + label.height / 2,
        ],
      ]
    : [[-half, -half, half, half]];
  const left = Math.min(...boxes.map(box => box[0])) - HALO,
    top = Math.min(...boxes.map(box => box[1])) - HALO;
  return {
    left,
    top,
    width: Math.max(...boxes.map(box => box[2])) + HALO - left,
    height: Math.max(...boxes.map(box => box[3])) + HALO - top,
  };
}

type MarkProps = {
  placed: PlacedMark;
  live: LiveCamera;
  width: number;
  onPress: (id: string) => void;
};

/** Um marcador preso a um ponto do mundo: anda com a câmera, sem crescer. */
const Mark = React.memo(function Mark({
  placed,
  live,
  width,
  onPress,
}: MarkProps) {
  const { mark, target, label } = placed;
  const [x, y] = mark.point;
  const style = useAnimatedStyle<ViewStyle>(() => {
    const now = live.get();
    const unit = now.width / width;
    return {
      transform: [
        { translateX: (x - now.x) / unit },
        { translateY: (y - now.y) / unit },
      ],
    };
  });
  const drawing = extent(placed);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.mark, target, style]}
    >
      {mark.kind === 'flag' && mark.selected ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`No mapa: ${mark.name}${mark.badge ? ', com aviso' : ''}`}
          accessibilityState={{ selected: Boolean(mark.selected) }}
          onPress={() => onPress(mark.id)}
          style={StyleSheet.absoluteFill}
        />
      )}
      <Svg
        pointerEvents="none"
        width={drawing.width}
        height={drawing.height}
        style={[
          styles.mark,
          { left: drawing.left - target.left, top: drawing.top - target.top },
        ]}
      >
        <G transform={`translate(${-drawing.left} ${-drawing.top})`}>
          <MarkDrawing mark={mark} label={label} />
        </G>
      </Svg>
    </Animated.View>
  );
});

type Props = {
  marks: readonly MapMark[];
  streets: readonly StreetLabel[];
  unit: number;
  /** O recorte desenhado: os marcadores de fora nem são criados. */
  region: Bounds;
  live: LiveCamera;
  width: number;
  onPress: (id: string) => void;
};

/** Os lugares por cima do desenho, em tamanho fixo e com alvo de toque. */
export const MapMarks = React.memo(function MapMarks({
  marks,
  streets,
  unit,
  region,
  live,
  width,
  onPress,
}: Props) {
  const placed = useMemo(
    () => placeMarks(marks, streets, unit).marks,
    [marks, streets, unit],
  );
  const [left, top, right, bottom] = region;
  return (
    <>
      {placed
        .filter(
          ({ mark: { point } }) =>
            point[0] > left &&
            point[0] < right &&
            point[1] > top &&
            point[1] < bottom,
        )
        .map(item => (
          <Mark
            key={item.mark.id}
            placed={item}
            live={live}
            width={width}
            onPress={onPress}
          />
        ))}
    </>
  );
});

const styles = StyleSheet.create({
  mark: { position: 'absolute' },
});
