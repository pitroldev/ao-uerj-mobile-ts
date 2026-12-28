import React, { useContext } from 'react';
import { Circle, G, Path, Text as SvgText, TSpan } from 'react-native-svg';
import { useTheme } from 'styled-components/native';
import type { IconName } from '@components/ui';
import type { Bounds, Point } from '@root/modules/campus-map/domain/types';
import { HaloText, MapGlyph } from '@features/CampusMap/MapText';
import { MapRegion, MapUnit } from '@features/CampusMap/mapRaster';
import { labelWidth } from '@features/CampusMap/placeMarks';
import { pathOf, UP } from '@features/CampusMap/relief';
import {
  overlapping,
  roomNumber,
  roomPath,
  WALL_HEIGHT,
  type FloorDrawing,
  type FloorLevel,
  type FloorRoomMark,
  type RoomShape,
} from './floorGeometry';

/** As salas em destaque num andar. */
export type FloorRooms = {
  chosen?: RoomShape;
  /** Falta o bloco da sala: ela pode ser qualquer uma destas. */
  candidates?: readonly RoomShape[];
};
const NO_ROOMS: readonly RoomShape[] = [];

const SYMBOLS: Record<FloorDrawing['symbols'][number]['kind'], IconName> = {
  wc: 'wc',
  stairs: 'stairs',
  lift: 'elevator',
};
/** Metros por dp em que os símbolos ainda não se atropelam. */
const SYMBOL_UNIT = 0.36;

const inside = ([x, y]: Point, [left, top, right, bottom]: Bounds) =>
  x > left && x < right && y > top && y < bottom;

/** Um nível do andar: o piso, as salas e as paredes baixas em volta delas. */
const Level = React.memo(function Level({
  level,
  chosen = '',
  door = '',
  candidates = '',
}: {
  level: FloorLevel;
  /** O contorno e a porta da sala escolhida, quando é deste nível. */
  chosen?: string;
  door?: string;
  candidates?: string;
}) {
  const theme = useTheme(),
    c = theme.colors;
  const palette = theme.campusMap.floor;
  /** `share`: do pé (0) ao topo (1) das paredes. */
  const at = (share: number) =>
    `translate(${level.offset[0] + UP[0] * WALL_HEIGHT * share} ${level.offset[1] + UP[1] * WALL_HEIGHT * share})`;
  const line = {
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  const walls = level.walls + level.surveyed;
  return (
    <>
      <G transform={at(0)}>
        <Path
          d={level.slab}
          fill={palette.base}
          stroke={palette.edge}
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <Path d={level.service} fill={palette.service} />
        <Path d={level.guessed} fill={palette.guessed} />
        <Path d={level.rooms} fill={palette.room} />
        <Path d={level.library} fill={palette.library} />
        <Path d={level.office} fill={palette.office} />
        <Path d={level.auditorium} fill={palette.auditorium} />
        <Path d={level.toilet} fill={palette.toilet} />
        <Path
          d={level.steps}
          {...line}
          stroke={palette.wall}
          strokeWidth={0.14}
        />
        <Path d={level.lifts} fill={palette.lift} />
        <Path
          d={walls}
          {...line}
          stroke={palette.wallSide}
          strokeWidth={0.42}
        />
      </G>
      <G transform={at(0.5)}>
        <Path
          d={walls}
          {...line}
          stroke={palette.wallSide}
          strokeWidth={0.42}
        />
      </G>
      <G transform={at(1)}>
        <Path
          d={level.walls}
          {...line}
          stroke={palette.wall}
          strokeWidth={0.34}
        />
        <Path
          d={level.surveyed}
          {...line}
          stroke={palette.edge}
          strokeWidth={0.42}
        />
        <Path d={level.pillars} fill={palette.pillar} />
      </G>
      <G transform={at(0.5)}>
        <Path d={level.doors} fill={palette.base} />
      </G>
      {/* por cima das paredes: a posição deduzida pode atravessar outra sala */}
      {chosen || candidates ? (
        <>
          <Path
            d={chosen || candidates}
            transform={at(0)}
            fill={chosen ? c.fill : c.selection}
          />
          {[0.25, 0.6, 1].map(share => (
            <Path
              key={share}
              d={chosen || candidates}
              transform={at(share)}
              {...line}
              stroke={share < 1 ? c.accent : c.accentLine}
              strokeWidth={0.42}
            />
          ))}
          <Path d={door} transform={at(0.6)} fill={palette.base} />
        </>
      ) : null}
    </>
  );
});

/** Os números das salas à vista: um texto por cor e direção, e não por sala. */
function RoomNumbers({
  marks,
  over,
}: {
  marks: readonly FloorRoomMark[];
  /** As salas em destaque: os números embaixo delas saem. */
  over: readonly RoomShape[];
}) {
  const theme = useTheme(),
    c = theme.colors;
  const unit = useContext(MapUnit);
  const region = useContext(MapRegion);
  if (!region) return null;
  const groups = new Map<
    string,
    {
      turned: boolean;
      size: number;
      recorded: boolean;
      rooms: FloorRoomMark[];
    }
  >();
  for (const mark of marks) {
    if (!mark.code || !inside(mark.label, region)) continue;
    if (mark.place?.category === 'bibliotecas') continue;
    if (
      over.some(
        ({ block, bounds }) =>
          block === mark.block && overlapping(bounds, mark.bounds),
      )
    )
      continue;
    const fits = roomNumber(mark.code, mark.bounds, unit);
    if (!fits) continue;
    // meio dp de diferença não se vê: menos tamanhos, menos textos
    const size = Math.floor(fits.size * 2) / 2;
    const { recorded } = mark;
    const key = `${recorded}-${fits.turned}-${size}`;
    const group = groups.get(key);
    if (group) group.rooms.push(mark);
    else
      groups.set(key, { turned: fits.turned, size, recorded, rooms: [mark] });
  }
  return (
    <>
      {[...groups].map(([key, { turned, size, recorded, rooms }]) => (
        <G
          key={key}
          transform={`${turned ? 'rotate(-90) ' : ''}scale(${unit})`}
        >
          <SvgText
            fontFamily={recorded ? theme.fonts.semibold : theme.fonts.medium}
            fontSize={size}
            textAnchor="middle"
            fill={recorded ? c.ink : c.inkMuted}
          >
            {rooms.map(({ key: id, code, label: [x, y] }) => (
              <TSpan
                key={id}
                x={(turned ? -y : x) / unit}
                y={(turned ? x : y) / unit + size * 0.36}
              >
                {code}
              </TSpan>
            ))}
          </SvgText>
        </G>
      ))}
    </>
  );
}

/** Banheiros, escadas, elevadores e os nomes das áreas grandes. */
function FloorSigns({ drawing }: { drawing: FloorDrawing }) {
  const theme = useTheme(),
    c = theme.colors;
  const unit = useContext(MapUnit);
  const region = useContext(MapRegion);
  if (!region) return null;
  return (
    <>
      {drawing.symbols
        .filter(({ at }) => unit < SYMBOL_UNIT && inside(at, region))
        .map(({ kind, at }) => (
          <G
            key={`${kind}-${at.join()}`}
            transform={`translate(${at[0]} ${at[1]}) scale(${unit})`}
          >
            <MapGlyph
              name={SYMBOLS[kind]}
              x={0}
              y={0}
              size={kind === 'lift' ? 18 : 14}
              color={c.inkMuted}
            />
          </G>
        ))}
      {drawing.names
        .filter(({ at }) => inside(at, region))
        .map(({ text, at, width, library }) => {
          const fits = width / unit > labelWidth(text) + 6;
          return (
            <G
              key={`${text}-${at.join()}`}
              transform={`translate(${at[0]} ${at[1]}) scale(${unit})`}
            >
              {library ? (
                <MapGlyph
                  name="menu_book"
                  x={0}
                  y={fits ? -9 : 0}
                  size={16}
                  color={c.accent}
                />
              ) : null}
              {fits ? (
                <HaloText
                  x={0}
                  y={library ? 8 : 0}
                  size={11}
                  color={library ? c.accent : c.inkMuted}
                  halo={
                    library
                      ? theme.campusMap.floor.library
                      : theme.campusMap.floor.auditorium
                  }
                >
                  {text}
                </HaloText>
              ) : null}
            </G>
          );
        })}
    </>
  );
}

/** A planta de um andar inteiro, na altura dele, com as rampas entre níveis. */
export const FloorPlan = React.memo(function FloorPlan({
  drawing,
  rooms: { chosen, candidates = NO_ROOMS } = {},
}: {
  drawing: FloorDrawing;
  rooms?: FloorRooms;
}) {
  const palette = useTheme().campusMap.floor;
  const levelOf = ({ block }: RoomShape) => (block === 'F' ? 'F' : 'arms');
  const chosenPath = chosen && roomPath(chosen);
  const line = {
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <>
      {drawing.ramps ? (
        <>
          <Path
            d={drawing.ramps}
            fill={palette.service}
            stroke={palette.edge}
            strokeWidth={0.5}
            strokeLinejoin="round"
          />
          <Path
            d={drawing.rampSteps}
            {...line}
            stroke={palette.wall}
            strokeWidth={0.14}
          />
          <Path
            d={drawing.arrows}
            {...line}
            stroke={palette.wall}
            strokeWidth={0.38}
          />
        </>
      ) : null}
      {drawing.levels.map(level => (
        <Level
          key={level.key}
          level={level}
          {...(chosen && levelOf(chosen) === level.key
            ? { chosen: chosenPath?.outline, door: chosenPath?.door }
            : undefined)}
          candidates={candidates
            .filter(room => levelOf(room) === level.key)
            .map(room => roomPath(room).outline)
            .join('')}
        />
      ))}
      <FloorSigns drawing={drawing} />
      <RoomNumbers
        marks={drawing.marks}
        over={chosen ? [chosen] : candidates}
      />
    </>
  );
});

/**
 * O trajeto, com o contorno claro que o separa da planta: o começo é o ponto,
 * e o fim, a seta. `faint`: o caminho inteiro, por baixo do trecho de agora.
 */
export function RouteLine({
  points,
  faint = false,
}: {
  points: readonly Point[];
  faint?: boolean;
}) {
  const c = useTheme().colors;
  const unit = useContext(MapUnit);
  if (!points.length) return null;
  const color = faint ? c.accentLine : c.accent;
  const line = {
    d: pathOf(points),
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  const [x, y] = points[0];
  const [endX, endY] = points[points.length - 1];
  const [fromX, fromY] = points[points.length - 2] ?? points[0];
  const heading = (Math.atan2(endY - fromY, endX - fromX) * 180) / Math.PI;
  return (
    <>
      {points.length > 1 ? (
        <>
          <Path {...line} stroke={c.surface} strokeWidth={7 * unit} />
          <Path {...line} stroke={color} strokeWidth={4 * unit} />
        </>
      ) : null}
      <Circle
        cx={x}
        cy={y}
        r={(points.length > 1 ? 4.5 : 7) * unit}
        fill={c.surface}
        stroke={color}
        strokeWidth={(points.length > 1 ? 2.5 : 4) * unit}
      />
      {points.length > 1 && !faint ? (
        <Path
          d="M6 0L-6 -7L-3 0L-6 7Z"
          transform={`translate(${endX} ${endY}) rotate(${heading}) scale(${unit})`}
          fill={color}
          stroke={c.surface}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      ) : null}
    </>
  );
}
