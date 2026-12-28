import React, { useContext } from 'react';
import { G, Path, Text as SvgText } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import { MapRegion, MapUnit } from './mapRaster';
import { placeMarks, type MapMark, type StreetLabel } from './placeMarks';
import {
  buildingRoof,
  type GroundShapes,
  type ReliefLayer,
  type Scenery,
} from './scenery';

/**
 * Trilhos, ruas, terreno e sombras. As beiras de todas as ruas vêm antes dos
 * leitos: as esquinas ficam abertas.
 */
const Ground = React.memo(function Ground({
  shapes,
  shadow,
}: {
  shapes: GroundShapes;
  shadow: string;
}) {
  const palette = useTheme().campusMap;
  const unit = useContext(MapUnit);
  const line = {
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <>
      {shapes.rails ? (
        <>
          <Path
            {...line}
            d={shapes.rails}
            stroke={palette.railbed}
            strokeWidth={6}
          />
          <Path
            {...line}
            d={shapes.platforms}
            stroke={palette.path}
            strokeWidth={4}
          />
          <Path
            {...line}
            d={shapes.rails}
            stroke={palette.rail}
            strokeWidth={unit}
          />
        </>
      ) : null}
      {shapes.streets.map(({ width, d }) => (
        <Path
          key={`edge-${width}`}
          {...line}
          d={d}
          stroke={palette.streetEdge}
          strokeWidth={width + 2 * unit}
        />
      ))}
      {shapes.streets.map(({ width, d }) => (
        <Path
          key={`street-${width}`}
          {...line}
          d={d}
          stroke={palette.street}
          strokeWidth={width}
        />
      ))}
      <Path
        d={shapes.campus}
        fill={palette.land}
        stroke={palette.landEdge}
        strokeWidth={unit}
      />
      <Path d={shapes.paved} fill={palette.path} />
      <Path d={shapes.paths} {...line} stroke={palette.path} strokeWidth={5} />
      {shapes.footbridges ? (
        <>
          <Path
            {...line}
            d={shapes.footbridges}
            stroke={palette.pathEdge}
            strokeWidth={5 + 2 * unit}
          />
          <Path
            {...line}
            d={shapes.footbridges}
            stroke={palette.path}
            strokeWidth={5}
          />
        </>
      ) : null}
      <Path d={shapes.patios} fill={palette.patio} />
      <Path d={shapes.water} fill={palette.water} />
      <Path d={shadow} fill={palette.shadow} fillRule="nonzero" />
      <Path
        d={shapes.flat}
        fill={palette.roof}
        stroke={palette.roofEdge}
        strokeWidth={0.7 * unit}
      />
    </>
  );
});

/**
 * Uma camada de prédios em relevo: paredes, janelas e telhados. As faces da
 * mesma cor vão num caminho só, porque dentro da camada nada se cobre.
 */
const Relief = React.memo(function Relief({
  layer,
  soft,
}: {
  layer: ReliefLayer;
  soft: boolean;
}) {
  const palette = useTheme().campusMap;
  const unit = useContext(MapUnit);
  const windows = soft ? 0.5 : 1;
  return (
    <>
      <Path d={layer.side} fill={palette.side} />
      <Path d={layer.front} fill={palette.front} />
      <Path
        d={layer.sideWindows}
        fill={palette.sideWindow}
        fillOpacity={windows}
      />
      <Path
        d={layer.frontWindows}
        fill={palette.frontWindow}
        fillOpacity={windows}
      />
      {layer.roof ? (
        <Path
          d={layer.roof}
          fill={palette.roof}
          fillRule="evenodd"
          stroke={palette.roofEdge}
          strokeWidth={0.6 * unit}
          strokeLinejoin="round"
        />
      ) : null}
    </>
  );
});

/** O telhado do prédio escolhido, ou o contorno dele no chão. */
function ChosenRoof({ d }: { d: string }) {
  const c = useTheme().colors;
  const unit = useContext(MapUnit);
  return (
    <Path
      d={d}
      fill={c.selection}
      fillRule="evenodd"
      stroke={c.accent}
      strokeWidth={2 * unit}
      strokeLinejoin="round"
    />
  );
}

/** Os prédios de trás para a frente, com o escolhido logo depois da camada dele. */
function Buildings({
  layers,
  chosen,
  soft = false,
}: {
  layers: readonly ReliefLayer[];
  chosen?: { id: string; roof: string };
  /** Embaixo de um andar aberto, as janelas dão lugar à planta. */
  soft?: boolean;
}) {
  return (
    <>
      {layers.map(layer => (
        <React.Fragment key={layer.key}>
          <Relief layer={layer} soft={soft} />
          {chosen && layer.ids.includes(chosen.id) ? (
            <ChosenRoof d={chosen.roof} />
          ) : null}
        </React.Fragment>
      ))}
    </>
  );
}

/** Os nomes das ruas, onde os marcadores deixam espaço. */
const StreetNames = React.memo(function StreetNames({
  streets,
  marks,
}: {
  streets: readonly StreetLabel[];
  marks: readonly MapMark[];
}) {
  const theme = useTheme();
  const unit = useContext(MapUnit);
  if (!useContext(MapRegion)) return null;
  const text = {
    y: 3.8,
    fontFamily: theme.fonts.semibold,
    fontSize: 10.5,
    textAnchor: 'middle' as const,
  };
  return (
    <G transform={`scale(${unit})`}>
      {placeMarks(marks, streets, unit).streets.map(
        ({ text: name, x, y, angle }) => (
          <G key={name} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <SvgText
              {...text}
              fill={theme.campusMap.street}
              stroke={theme.campusMap.street}
              strokeWidth={3}
              strokeLinejoin="round"
            >
              {name}
            </SvgText>
            <SvgText {...text} fill={theme.colors.inkMuted}>
              {name}
            </SvgText>
          </G>
        ),
      )}
    </G>
  );
});

type SceneProps = {
  scenery: Scenery;
  /** O prédio escolhido. */
  building?: string;
  /** Os nomes das ruas, que desviam dos marcadores; sem eles, só o desenho. */
  streets?: readonly StreetLabel[];
  marks?: readonly MapMark[];
  /** O Pavilhão cortado num andar, no lugar do inteiro. */
  cut?: { shadow: string; layers: readonly ReliefLayer[] };
  /** Entre os prédios em volta e o Pavilhão: o caminho por fora. */
  children?: React.ReactNode;
};

/** Um campus em relevo, em metros: o chão, as ruas e os prédios. */
export const Scene = React.memo(function Scene({
  scenery,
  building,
  streets,
  marks,
  cut,
  children,
}: SceneProps) {
  const roof = building ? buildingRoof(scenery, building) : undefined;
  const chosen = building && roof ? { id: building, roof } : undefined;
  return (
    <>
      <Ground shapes={scenery.ground} shadow={cut?.shadow ?? scenery.shadow} />
      {streets && marks ? (
        <StreetNames streets={streets} marks={marks} />
      ) : null}
      {chosen && scenery.flats.some(({ id }) => id === chosen.id) ? (
        <ChosenRoof d={chosen.roof} />
      ) : null}
      <Buildings layers={scenery.neighbours} chosen={chosen} />
      {children}
      <Buildings
        layers={cut?.layers ?? scenery.pavilion}
        chosen={cut ? undefined : chosen}
        soft={Boolean(cut)}
      />
    </>
  );
});
