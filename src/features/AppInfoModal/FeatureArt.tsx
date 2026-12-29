import React, { memo } from 'react';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';

import type { IconName } from '@components/ui';
import { MapGlyph } from '@features/CampusMap/MapText';

/** O lado da miniatura, em dp: os desenhos usam a mesma medida. */
const SIDE = 64;

const Frame = styled.View`
  width: ${SIDE}px;
  height: ${SIDE}px;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.colors.accentSoft};
`;

/** Uma caixa com o canto cortado do app. */
const box = (x: number, y: number, width: number, height: number, r: number) =>
  `M${x + r} ${y}H${x + width}V${y + height - r}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** O texto é parte do desenho: não cresce com a fonte do sistema. */
function Label({
  x,
  y,
  size,
  color,
  weight = 'semibold',
  children,
}: {
  x: number;
  y: number;
  size: number;
  color?: string;
  weight?: 'regular' | 'semibold';
  children: string;
}) {
  const theme = useTheme();
  return (
    <SvgText
      x={x}
      y={y}
      fontFamily={theme.fonts[weight]}
      fontSize={size}
      textAnchor="middle"
      fill={color ?? theme.colors.ink}
    >
      {children}
    </SvgText>
  );
}

/** Um selo redondo; o anel da cor do fundo o solta do desenho. */
function Badge({
  x,
  y,
  icon,
  color,
  ink,
}: {
  x: number;
  y: number;
  icon: IconName;
  color: string;
  ink: string;
}) {
  const theme = useTheme();
  return (
    <>
      <Circle
        cx={x}
        cy={y}
        r={9.5}
        fill={color}
        stroke={theme.colors.accentSoft}
        strokeWidth={2}
      />
      <MapGlyph name={icon} x={x} y={y} size={12} color={ink} />
    </>
  );
}

/** O cartão da aula de agora, com a barra do que já passou. */
function ClassArt() {
  const { colors } = useTheme();
  return (
    <>
      <Path
        d={box(8, 14, 48, 36, 6)}
        fill={colors.surface}
        stroke={colors.accentLine}
      />
      <Path
        d="M14 14H56V18.5H8.6A6 6 0 0 1 14 14Z"
        fill={colors.surfaceStrong}
      />
      <Path
        d="M14 14H40.5a2.25 2.25 0 0 1 0 4.5H8.6A6 6 0 0 1 14 14Z"
        fill={colors.accent}
      />
      <Label x={32} y={38.5} size={12.5}>
        35 min
      </Label>
    </>
  );
}

/** A placa da sala, confirmada pela turma. */
function RoomArt() {
  const { colors, status } = useTheme();
  return (
    <>
      <Path
        d={box(9, 14, 44, 32, 6)}
        fill={colors.surface}
        stroke={colors.accentLine}
      />
      <Label
        x={28.5}
        y={25.5}
        size={8}
        color={colors.inkMuted}
        weight="regular"
      >
        Sala
      </Label>
      <Label x={28.5} y={39.5} size={14.5}>
        207
      </Label>
      <Badge
        x={51.5}
        y={46}
        icon="check"
        color={status.good.ink}
        ink={status.good.bg}
      />
    </>
  );
}

const day = (index: number) =>
  box(
    8.5 + (index % 3) * 16.2,
    9.5 + Math.floor(index / 3) * 15.8,
    14.6,
    13.4,
    3,
  );
const HELD = [0, 2, 3, 4].map(day).join('');
const COMING = [6, 7, 8].map(day).join('');

/** Os dias de aula: um com falta, um com prova e os que ainda vêm. */
function SubjectArt() {
  const { colors, status } = useTheme();
  return (
    <>
      <Path d={HELD} fill={colors.surface} stroke={colors.fieldBorder} />
      <Path
        d={COMING}
        fill={colors.surface}
        stroke={colors.fieldBorder}
        strokeDasharray="2 1.6"
      />
      <Path d={day(1)} fill={status.bad.ink} />
      <Path d={day(5)} fill={colors.fill} />
      <Label x={48.2} y={35.1} size={8} color={colors.onFill}>
        P2
      </Label>
    </>
  );
}

/** Uma cadeira, com o encosto mais redondo que o assento. */
const seat = (index: number) =>
  `M${8 + (index % 4) * 12.6} ${20.4 + Math.floor(index / 4) * 12.6}` +
  'a3.4 3.4 0 0 1 3.4-3.4h3.4a3.4 3.4 0 0 1 3.4 3.4v5.1' +
  'a1.7 1.7 0 0 1-1.7 1.7h-6.8a1.7 1.7 0 0 1-1.7-1.7z';
/** A 3 fica embaixo do sino; a 6 é a que vagou. */
const TAKEN = [0, 1, 2, 4, 5, 7, 8, 9, 10, 11].map(seat).join('');

/** A turma cheia, com um lugar que abriu. */
function SeatArt() {
  const { colors, status } = useTheme();
  return (
    <>
      <Path d={TAKEN} fill={colors.fieldBorder} />
      <Path d={seat(6)} fill={status.good.ink} />
      <Badge
        x={50}
        y={16}
        icon="notifications"
        color={colors.fill}
        ink={colors.onFill}
      />
    </>
  );
}

const PEOPLE = [9.5, 14.5, 19.5, 24.5, 39.5, 44.5, 49.5, 54.5];

/** A fila do RID: a pessoa, antes do traço da última vaga. */
function RidArt() {
  const { colors } = useTheme();
  return (
    <>
      <Label x={32} y={32} size={17} color={colors.accent}>
        15º
      </Label>
      {PEOPLE.map(x => (
        <Circle key={x} cx={x} cy={44} r={1.7} fill={colors.fieldBorder} />
      ))}
      <Circle cx={32} cy={44} r={4.6} fill={colors.accent} />
      <Path d="M47 37.5V50.5" stroke={colors.ink} strokeWidth={1.6} />
    </>
  );
}

const CLASSES = [
  { shift: 'morning', x: 15.5, y: 25.5, width: 22 },
  { shift: 'afternoon', x: 23, y: 34.2, width: 25.5 },
  { shift: 'night', x: 15.5, y: 42.9, width: 17 },
] as const;

/** Um calendário com três aulas, nas cores dos turnos. */
function CalendarArt() {
  const { colors, shift: shifts } = useTheme();
  return (
    <>
      <Path
        d={box(11, 12, 42, 42, 6)}
        fill={colors.surface}
        stroke={colors.accentLine}
      />
      <Path d="M17 12H53V22H11V18A6 6 0 0 1 17 12Z" fill={colors.fill} />
      <Path
        d="M20 9.5V14.5M44 9.5V14.5"
        stroke={colors.accent}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      {CLASSES.map(({ shift, x, y, width }) => (
        <React.Fragment key={shift}>
          <Path
            d={box(x, y, width, 7, 2)}
            fill={shifts[shift].bg}
            stroke={shifts[shift].line}
            strokeWidth={0.8}
          />
          <Path
            d={`M${x + 3} ${y + 3.5}h${width - 8.5}`}
            stroke={shifts[shift].ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </React.Fragment>
      ))}
    </>
  );
}

const ROUTE = 'M59.5 7L57 53L36.5 57.5L35.5 52.5';

/** Um pedaço do Mapa: o caminho até o prédio e a placa da sala. */
function MapArt() {
  const { colors, campusMap: map } = useTheme();
  return (
    <>
      <Path d={`M0 0H${SIDE}V${SIDE}H0Z`} fill={map.ground} />
      <Path d="M-4 17L70 1" stroke={map.streetEdge} strokeWidth={10.4} />
      <Path d="M-4 17L70 1" stroke={map.street} strokeWidth={9} />
      <Path
        d="M2 25L62 12L72 60L10 72Z"
        fill={map.land}
        stroke={map.landEdge}
      />
      <Path d="M10 44.5L52 35.5V47L10 56Z" fill={map.front} />
      <Path d="M6.5 35.5L10 44.5V56L6.5 47Z" fill={map.side} />
      <Path
        d="M10 44.5L52 35.5L48.5 26.5L6.5 35.5Z"
        fill={map.roof}
        stroke={map.roofEdge}
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <Path
        d="M13 48.3L49.5 40.5M13 52L49.5 44.2"
        stroke={map.frontWindow}
        strokeWidth={1.4}
        strokeDasharray="2.6 2"
      />
      <Path
        d={ROUTE}
        fill="none"
        stroke={map.roof}
        strokeWidth={4.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d={ROUTE}
        fill="none"
        stroke={colors.accent}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M33 34L29 28H21a5 5 0 0 1-5-5V18a5 5 0 0 1 5-5H50V23a5 5 0 0 1-5 5H37Z"
        fill={colors.fill}
        stroke={colors.onFill}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Label x={33} y={24} size={10} color={colors.onFill}>
        6029
      </Label>
    </>
  );
}

const ART = {
  class: ClassArt,
  room: RoomArt,
  subject: SubjectArt,
  seat: SeatArt,
  rid: RidArt,
  calendar: CalendarArt,
  map: MapArt,
};
export type FeatureArtName = keyof typeof ART;

/**
 * A miniatura de uma função: o desenho dela no app, nas cores do tema. Sem
 * `art`, o ícone no mesmo quadro. Só acompanha o texto da linha.
 */
export const FeatureArt = memo(function FeatureArt({
  art,
  icon,
}: {
  art?: FeatureArtName;
  icon: IconName;
}) {
  const theme = useTheme();
  const Drawing = art && ART[art];
  return (
    <Frame
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={SIDE} height={SIDE} viewBox={`0 0 ${SIDE} ${SIDE}`}>
        {Drawing ? (
          <Drawing />
        ) : (
          <MapGlyph
            name={icon}
            x={SIDE / 2}
            y={SIDE / 2}
            size={theme.sizes.icon.empty}
            color={theme.colors.accent}
          />
        )}
      </Svg>
    </Frame>
  );
});
