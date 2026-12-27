import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import type { AnimatedStyle } from 'react-native-reanimated';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import { OUTLINED_GLYPHS } from '@components/ui';
import { campusOf } from '@root/modules/campus/domain/campus';
import {
  frameCamera,
  isInside,
  zoomCamera,
  type Camera,
} from '@root/modules/campus-map/domain/geometry';
import type {
  Bounds,
  Point,
  SmallCampusAtlas,
  SmallCampusPlace,
} from '@root/modules/campus-map/domain/types';
import { MapLayer } from './MapLayer';
import { MapToolbar } from './MapToolbar';
import {
  CLOSEST,
  FARTHEST,
  smallCampusMarks,
  STOP_SIZE,
  type MapMarks,
  type PlaceMark,
} from './smallCampusMarks';
import { useMapCamera } from './useMapCamera';
import { usePlotSize } from './usePlotSize';

type Props = {
  atlas: SmallCampusAtlas;
  place?: SmallCampusPlace;
  onSelect: (place: SmallCampusPlace) => void;
};

/** Antes da primeira medida, só para a câmera ter um formato. */
const UNMEASURED = { width: 390, height: 430 };
/** Larguras das ruas, em metros. */
const MAIN_STREET = 12.5;
const SMALL_STREET = 6.5;

const linePath = (points: readonly Point[]) =>
  points.map(([x, y], index) => `${index ? 'L' : 'M'}${x} ${y}`).join('');
const areaPath = (points: readonly Point[]) => `${linePath(points)}Z`;

/** O campus inteiro, com os pontos de ônibus e os nomes das ruas. */
function wholeCampus(
  atlas: SmallCampusAtlas,
  width: number,
  height: number,
): Camera {
  const fitted = frameCamera(
    [
      ...atlas.outline,
      ...atlas.places.map(({ point }) => point),
      ...atlas.streetLabels.map(({ point }) => point),
    ],
    width,
    height,
    32,
  );
  // numa tela baixa, o que não couber fica a um arrastar de distância
  const unit = Math.min(FARTHEST, fitted.width / width);
  return zoomCamera(fitted, fitted.width / (unit * width), 0, Infinity);
}

/** Mais perto do escolhido, com o resto do campus ainda à vista. */
function closeTo([px, py]: Point, whole: Camera): Camera {
  const camera = zoomCamera(whole, 1 / 0.73, 0, Infinity);
  const centre = [whole.x + whole.width / 2, whole.y + whole.height / 2];
  return {
    ...camera,
    x: camera.x + (px - centre[0]) * 0.8,
    y: camera.y + (py - centre[1]) * 0.8,
  };
}

/** Até onde se arrasta: 40 m além do que está no desenho. */
function reach(atlas: SmallCampusAtlas): Bounds {
  const points = [...atlas.outline, ...atlas.places.map(({ point }) => point)];
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  return [
    Math.min(...xs) - 40,
    Math.min(...ys) - 40,
    Math.max(...xs) + 40,
    Math.max(...ys) + 40,
  ];
}

/**
 * O desenho de um campus pequeno: as ruas, os prédios e os lugares, com o
 * norte para cima. A câmera e o cache são os mesmos do Maracanã.
 */
export const SmallCampusCanvas = React.memo(function SmallCampusCanvas({
  atlas,
  place,
  onSelect,
}: Props) {
  const palette = useTheme().campusMap;
  const [plotRef, plotSize, onPlotLayout] = usePlotSize();
  const { width, height } = plotSize ?? UNMEASURED;
  const whole = useMemo(
    () => wholeCampus(atlas, width, height),
    [atlas, width, height],
  );
  const initialCamera = useMemo(
    () => (place ? closeTo(place.point, whole) : whole),
    [place, whole],
  );
  const centreWithin = useMemo(() => reach(atlas), [atlas]);
  const limits = [CLOSEST * width, FARTHEST * width] as const;
  const { camera, gesture, animatedStyle, setCamera } = useMapCamera({
    initialCamera,
    width,
    height,
    resetKey: `${place?.id ?? ''}|${width}:${height}`,
    minWidth: limits[0],
    maxWidth: limits[1],
    centreWithin,
  });

  return (
    <View
      style={[styles.canvas, { backgroundColor: palette.ground }]}
      testID="small-campus-canvas"
    >
      <GestureHandlerRootView
        style={styles.plot}
        testID="small-campus-plot"
        onLayout={onPlotLayout}
      >
        <GestureDetector gesture={gesture}>
          <View
            ref={plotRef}
            style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
            collapsable={false}
          >
            {plotSize ? (
              <SmallCampusDrawing
                atlas={atlas}
                selected={place?.id}
                onSelect={onSelect}
                camera={camera}
                width={width}
                height={height}
                animatedStyle={animatedStyle}
              />
            ) : null}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      <MapToolbar
        unit={camera.width / width}
        onZoom={factor =>
          setCamera(current => zoomCamera(current, factor, ...limits))
        }
        onReset={() => setCamera(whole)}
      />
    </View>
  );
});

type DrawingProps = {
  atlas: SmallCampusAtlas;
  selected?: string;
  onSelect: (place: SmallCampusPlace) => void;
  camera: Camera;
  width: number;
  height: number;
  animatedStyle: AnimatedStyle<ViewStyle>;
};

/** Só existe depois de a área ter medida. */
function SmallCampusDrawing({
  atlas,
  selected,
  onSelect,
  camera,
  width,
  height,
  animatedStyle,
}: DrawingProps) {
  const unit = camera.width / width;
  const marks = useMemo(
    () => smallCampusMarks(atlas, unit, selected),
    [atlas, unit, selected],
  );
  const left = -camera.x / unit,
    top = -camera.y / unit;

  /** O toque no telhado, fora do nome: o prédio debaixo do dedo. */
  function pressBuilding({ nativeEvent }: GestureResponderEvent) {
    const point: Point = [
      camera.x + nativeEvent.locationX * unit,
      camera.y + nativeEvent.locationY * unit,
    ];
    const building = atlas.buildings.find(({ ring }) => isInside(point, ring));
    const place = atlas.places.find(({ id }) => id === building?.id);
    if (place) onSelect(place);
  }

  return (
    <MapLayer
      camera={camera}
      width={width}
      height={height}
      projection="screen"
      animatedStyle={animatedStyle}
      accessibilityLabel={`Campus ${campusOf(atlas.campus).name}, norte para cima, ruas, prédios e portões`}
      targets={
        <>
          <Pressable
            testID="small-campus-buildings"
            accessible={false}
            importantForAccessibility="no"
            onPress={pressBuilding}
            style={StyleSheet.absoluteFill}
          />
          {marks.places.map(({ place }, index) => {
            const target = marks.targets[index];
            return (
              <Pressable
                key={place.id}
                accessibilityRole="button"
                // dois portões têm o mesmo nome: a rua e o vizinho dizem qual
                accessibilityLabel={`No mapa: ${place.category === 'portoes' ? `${place.name}, ${place.subtitle}` : place.name}`}
                onPress={() => onSelect(place)}
                style={[
                  styles.target,
                  {
                    left: left + target.left,
                    top: top + target.top,
                    width: target.width,
                    height: target.height,
                  },
                ]}
              />
            );
          })}
        </>
      }
    >
      <G transform={`translate(${left} ${top})`}>
        <G transform={`scale(${1 / unit})`}>
          <CampusGround atlas={atlas} unit={unit} selected={selected} />
        </G>
        <Marks marks={marks} selected={selected} />
      </G>
    </MapLayer>
  );
}

/** Ruas, terreno e prédios em metros: arrastar não muda nada aqui. */
const CampusGround = React.memo(function CampusGround({
  atlas,
  unit,
  selected,
}: {
  atlas: SmallCampusAtlas;
  unit: number;
  selected?: string;
}) {
  const theme = useTheme(),
    c = theme.colors;
  const palette = theme.campusMap;
  // as ruas menores embaixo, e todas as beiras antes dos leitos: as esquinas
  // ficam abertas
  const streets = atlas.streets
    .map(({ main, line }) => ({
      width: main ? MAIN_STREET : SMALL_STREET,
      d: linePath(line),
    }))
    .sort((a, b) => a.width - b.width);
  return (
    <>
      {streets.map(({ d, width }) => (
        <Path
          key={`edge-${d}`}
          d={d}
          fill="none"
          stroke={palette.streetEdge}
          strokeWidth={width + 2 * unit}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {streets.map(({ d, width }) => (
        <Path
          key={`street-${d}`}
          d={d}
          fill="none"
          stroke={palette.street}
          strokeWidth={width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <Path
        d={areaPath(atlas.outline)}
        fill={palette.land}
        stroke={palette.outline}
        strokeWidth={unit}
      />
      <Path d={areaPath(atlas.parking)} fill={palette.ground} />
      {atlas.paths.map(points => (
        <Path
          key={linePath(points)}
          d={linePath(points)}
          fill="none"
          stroke={palette.street}
          strokeWidth={4 * unit}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <Path
        d={areaPath(atlas.court)}
        fill="none"
        stroke={palette.outline}
        strokeWidth={0.8 * unit}
      />
      {atlas.buildings.map(({ id, ring }) => (
        <Path
          key={id}
          d={areaPath(ring)}
          fill={id === selected ? c.selection : palette.building}
          stroke={id === selected ? c.accent : palette.outline}
          strokeWidth={(id === selected ? 1.8 : 0.8) * unit}
        />
      ))}
    </>
  );
});

/** Os nomes das ruas e dos lugares, em dp: o tamanho não muda com o zoom. */
const Marks = React.memo(function Marks({
  marks,
  selected,
}: {
  marks: MapMarks;
  selected?: string;
}) {
  const theme = useTheme();
  const text = {
    fontFamily: theme.fonts.semibold,
    fontSize: 10,
    textAnchor: 'middle' as const,
    fill: theme.colors.inkMuted,
  };
  return (
    <>
      {marks.streets.map(({ text: name, x, y, angle }) => (
        <G key={name} transform={`rotate(${angle} ${x} ${y})`}>
          <SvgText
            {...text}
            x={x}
            y={y + 3.5}
            stroke={theme.campusMap.street}
            strokeWidth={3}
            strokeLinejoin="round"
          >
            {name}
          </SvgText>
          <SvgText {...text} x={x} y={y + 3.5}>
            {name}
          </SvgText>
        </G>
      ))}
      {marks.places.map(mark => (
        <Mark
          key={mark.place.id}
          mark={mark}
          selected={mark.place.id === selected}
        />
      ))}
    </>
  );
});

function Mark({ mark, selected }: { mark: PlaceMark; selected: boolean }) {
  const theme = useTheme(),
    c = theme.colors;
  const { place, anchor, kind, fits, x, y, width, height } = mark;
  const text = {
    x,
    fontFamily: theme.fonts.semibold,
    fontSize: 11,
    textAnchor: 'middle' as const,
  };
  if (kind === 'letter')
    return (
      <>
        <Circle
          cx={x}
          cy={y}
          r={width / 2}
          fill={selected ? c.fill : c.surface}
          stroke={selected ? c.onFill : c.ruleStrong}
          strokeWidth={1}
        />
        <SvgText
          {...text}
          y={y + 4.3}
          fontSize={12}
          fill={selected ? c.onFill : c.accent}
        >
          {place.letter}
        </SvgText>
      </>
    );
  if (kind === 'stop') {
    const glyph = STOP_SIZE - 5;
    return (
      <>
        <Rect
          x={x - width / 2}
          y={y - height / 2}
          width={width}
          height={height}
          rx={3.5}
          fill={selected ? c.fill : c.surface}
          stroke={selected ? c.onFill : c.accent}
          strokeWidth={1.2}
        />
        <Path
          d={OUTLINED_GLYPHS.directions_bus}
          fill={selected ? c.onFill : c.accent}
          transform={`translate(${x - glyph / 2} ${y + glyph / 2}) scale(${glyph / 960})`}
        />
      </>
    );
  }
  const pinned = place.category === 'portoes';
  return (
    <>
      {fits && (pinned || Math.hypot(x - anchor[0], y - anchor[1]) > 24) ? (
        <Path
          d={`M${anchor.join(' ')}L${x} ${y}`}
          stroke={c.fieldBorder}
          strokeWidth={1}
        />
      ) : null}
      {pinned ? (
        <Circle
          cx={anchor[0]}
          cy={anchor[1]}
          r={4}
          fill={selected ? c.fill : c.inkMuted}
          stroke={c.surface}
          strokeWidth={1.5}
        />
      ) : null}
      {fits ? (
        <>
          <Rect
            x={x - width / 2}
            y={y - height / 2}
            width={width}
            height={height}
            rx={3}
            fill={selected ? c.fill : c.surface}
            fillOpacity={selected ? 1 : 0.9}
          />
          <SvgText {...text} y={y + 4} fill={selected ? c.onFill : c.ink}>
            {place.name}
          </SvgText>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, minHeight: 120, overflow: 'hidden' },
  plot: { flex: 1, overflow: 'hidden' },
  target: { position: 'absolute' },
});
