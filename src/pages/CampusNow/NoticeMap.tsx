import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import styled, { useTheme } from 'styled-components/native';

import { Icon, Text } from '@components/ui';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { MiniCampusMap, NORTH_MARK } from '@features/CampusMap/MiniCampusMap';
import type { CampusAtlas, Point } from '@root/modules/campus-map/domain/types';
import type {
  CampusNotice,
  NoticePlace,
} from '@root/modules/campus-now/domain/campusNow';
import {
  KIND_TEXT,
  noticeTitle,
  shortPlaceText,
} from '@root/modules/campus-now/presentation/campusNowText';

/** Altura do desenho: o Pavilhão inteiro, o bandejão e os portões perto. */
const HEIGHT = 232;
const PIN = 28;
const LABEL_HEIGHT = 22;
/** Os lugares que enquadram o mapa mesmo sem aviso: o Pavilhão inteiro. */
const FRAME_PLACES = ['bloco-a', 'bloco-f', 'bloco-e', 'ru'];

const Legend = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  column-gap: ${({ theme }) => theme.spacing.lg}px;
  row-gap: ${({ theme }) => theme.spacing.xs}px;
  margin-top: ${({ theme }) => theme.spacing.sm}px;
`;

const LegendItem = styled.View`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs + 2}px;
`;

const Swatch = styled.View<{ $color: string; $fill: string; $dashed: boolean }>`
  width: 12px;
  height: 12px;
  border-radius: 6px;
  border-width: 2px;
  border-style: ${({ $dashed }) => ($dashed ? 'dashed' : 'solid')};
  border-color: ${({ $color }) => $color};
  background-color: ${({ $fill }) => $fill};
`;

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + 2 &&
  a.x + a.width + 2 > b.x &&
  a.y < b.y + b.height + 2 &&
  a.y + a.height + 2 > b.y;

/** O ponto do atlas de cada lugar: o bloco, o bandejão ou o portão. */
function placePoint(atlas: CampusAtlas, place: NoticePlace): Point | null {
  const id =
    place.type === 'elevators'
      ? 'bloco-c'
      : place.type === 'ru'
        ? 'ru'
        : place.type === 'gate'
          ? place.gate
          : 'block' in place
            ? `bloco-${place.block.toLowerCase()}`
            : null;
  return atlas.places.find(item => item.id === id)?.point ?? null;
}

type Pin = { notice: CampusNotice; point: Point; count: number };

/** Um pino por lugar: o aviso do aluno na frente e, depois, o confirmado. */
function pinsOf(
  atlas: CampusAtlas,
  notices: readonly CampusNotice[],
  selected: string | null,
): Pin[] {
  const pins = new Map<string, Pin>();
  const rank = (notice: CampusNotice) =>
    (notice.mine ? 4 : 0) +
    (notice.confirmed ? 2 : 0) +
    (notice.id === selected ? 8 : 0);
  for (const notice of notices) {
    const point = placePoint(atlas, notice.place);
    if (!point) continue;
    const key = point.join(',');
    const known = pins.get(key);
    pins.set(key, {
      notice:
        known && rank(known.notice) >= rank(notice) ? known.notice : notice,
      point,
      count: (known?.count ?? 0) + 1,
    });
  }
  return [...pins.values()];
}

/**
 * Onde vai cada pino e o rótulo dele, sem cobrir outro nem o norte e, se der,
 * nem a letra de um bloco.
 */
function layPins(
  pins: readonly Pin[],
  at: (point: Point) => Point,
  width: number,
  letters: readonly Box[],
) {
  const half = PIN / 2;
  const spots = pins.map(pin => {
    const [x, y] = at(pin.point);
    return { pin, x, y };
  });
  // os pinos primeiro: um rótulo nunca passa por baixo de outro pino
  const placed: Box[] = [
    { x: width - NORTH_MARK.width, y: 0, ...NORTH_MARK },
    ...spots.map(({ x, y }) => ({
      x: x - half,
      y: y - half,
      width: PIN,
      height: PIN,
    })),
  ];
  return spots.map(({ pin, x, y }) => {
    const kind = KIND_TEXT[pin.notice.kind].label;
    const text = pin.count > 1 ? `${kind} +${pin.count - 1}` : kind;
    const labelWidth = text.length * 7.6 + 18;
    const free = [
      { x: x + half + 4, y: y - LABEL_HEIGHT / 2 },
      { x: x - half - 4 - labelWidth, y: y - LABEL_HEIGHT / 2 },
      { x: x - labelWidth / 2, y: y + half + 2 },
      { x: x - labelWidth / 2, y: y - half - 2 - LABEL_HEIGHT },
    ]
      .map(spot => ({
        x: Math.max(4, Math.min(width - labelWidth - 4, spot.x)),
        y: Math.max(4, Math.min(HEIGHT - LABEL_HEIGHT - 4, spot.y)),
        width: labelWidth,
        height: LABEL_HEIGHT,
      }))
      .filter(spot => !placed.some(other => overlaps(spot, other)));
    const box =
      free.find(spot => !letters.some(letter => overlaps(spot, letter))) ??
      free.at(0);
    if (box) placed.push(box);
    return { pin, x, y, box, text };
  });
}

type Tone = 'confirmed' | 'new' | 'mine';
const toneOf = (notice: CampusNotice): Tone =>
  notice.mine ? 'mine' : notice.confirmed ? 'confirmed' : 'new';

/**
 * Os avisos de agora no desenho do Mapa, sem gestos: um pino por lugar, com o
 * ícone do tipo e um rótulo curto. Confirmado em azul claro, novo tracejado em
 * cinza, o do aluno em azul cheio. Tocar num pino escolhe o aviso na lista.
 */
export function NoticeMap({
  notices,
  selected,
  onSelect,
}: {
  notices: readonly CampusNotice[];
  selected: string | null;
  onSelect: (notice: CampusNotice) => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const { campusMap } = useAppServices();
  const atlas = campusMap.atlas;
  const pins = pinsOf(atlas, notices, selected);
  const points = [
    ...atlas.places
      .filter(({ id }) => FRAME_PLACES.includes(id))
      .map(({ point }) => point),
    ...pins.map(({ point }) => point),
  ];
  return (
    <View>
      <MiniCampusMap
        height={HEIGHT}
        points={points}
        padding={30}
        accessibilityLabel={
          notices.length
            ? `Mapa do campus com ${notices.length} ${notices.length === 1 ? 'aviso' : 'avisos'}`
            : 'Mapa do campus, sem avisos agora'
        }
      >
        {({ at, width, letters }) => {
          const marks = layPins(pins, at, width, letters);
          return (
            <>
              {marks.map(({ pin, box, text }) =>
                box ? (
                  <View
                    key={`label-${pin.notice.id}`}
                    pointerEvents="none"
                    style={[
                      styles.label,
                      {
                        left: box.x,
                        top: box.y,
                        width: box.width,
                        height: box.height,
                        backgroundColor: c.surface,
                        borderColor: c.rule,
                        borderRadius: theme.radii.xs,
                      },
                    ]}
                    importantForAccessibility="no-hide-descendants"
                    accessibilityElementsHidden
                  >
                    <Text variant="caption" numberOfLines={1}>
                      {text}
                    </Text>
                  </View>
                ) : null,
              )}
              {marks.map(({ pin, x, y }) => (
                <NoticePin
                  key={pin.notice.id}
                  pin={pin}
                  x={x}
                  y={y}
                  chosen={pin.notice.id === selected}
                  onPress={() => onSelect(pin.notice)}
                />
              ))}
            </>
          );
        }}
      </MiniCampusMap>
      <Legend>
        <LegendItem>
          <Swatch $color={c.accent} $fill={c.accentSoft} $dashed={false} />
          <Text variant="caption" tone="muted">
            Confirmado
          </Text>
        </LegendItem>
        <LegendItem>
          <Swatch $color={c.inkMuted} $fill={c.surface} $dashed />
          <Text variant="caption" tone="muted">
            Novo
          </Text>
        </LegendItem>
        <LegendItem>
          <Swatch $color={c.fill} $fill={c.fill} $dashed={false} />
          <Text variant="caption" tone="muted">
            Seu aviso
          </Text>
        </LegendItem>
      </Legend>
    </View>
  );
}

function NoticePin({
  pin: { notice, count },
  x,
  y,
  chosen,
  onPress,
}: {
  pin: Pin;
  x: number;
  y: number;
  chosen: boolean;
  onPress: () => void;
}) {
  const theme = useTheme(),
    c = theme.colors;
  const tone = toneOf(notice);
  const look = {
    mine: { ring: c.fill, fill: c.fill, ink: c.onFill },
    confirmed: { ring: c.accent, fill: c.accentSoft, ink: c.accent },
    new: { ring: c.inkMuted, fill: c.surface, ink: c.inkMuted },
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`${noticeTitle(notice)}, ${shortPlaceText(notice.place)}${count > 1 ? `, e mais ${count - 1} no mesmo lugar` : ''}${tone === 'new' ? ', novo' : ''}`}
      accessibilityState={{ selected: chosen }}
      style={[
        styles.pin,
        {
          left: x - PIN / 2,
          top: y - PIN / 2,
          backgroundColor: look.fill,
          borderColor: look.ring,
          borderStyle: tone === 'new' ? 'dashed' : 'solid',
          borderWidth: chosen ? 3 : 2,
        },
      ]}
    >
      <Icon
        name={KIND_TEXT[notice.kind].icon}
        size={theme.sizes.icon.sm}
        color={look.ink}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pin: {
    position: 'absolute',
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    borderWidth: 1,
    paddingHorizontal: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
