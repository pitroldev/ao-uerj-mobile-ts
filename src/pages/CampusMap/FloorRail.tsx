import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance } from 'react-native';
import styled, { useTheme } from 'styled-components/native';
import { Text } from '@components/ui';
import { floorLabel } from '@root/modules/campus-map/domain/parseLocation';
import type { Floor } from '@root/modules/campus-map/domain/types';

const ITEM = 44;
const PADDING = 4;

const Rail = styled.View`
  flex-shrink: 1;
  width: 52px;
  border-radius: ${({ theme }) => theme.radii.lg}px;
  border-top-right-radius: 0px;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.ruleStrong};
  background-color: ${({ theme }) => theme.colors.surface};
  overflow: hidden;
`;

const Item = styled(Pressable)<{ $current: boolean }>`
  height: ${ITEM}px;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.radii.md}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme, $current }) =>
    $current ? theme.colors.fill : 'transparent'};
`;

const level = (floor: Floor) =>
  floor === 'SE' ? -1 : floor === 'T' ? 0 : Number(floor);
const shortLabel = (floor: Floor) => (/^\d/.test(floor) ? `${floor}º` : floor);

/** Os andares do Pavilhão, do mais alto ao mais baixo, como num elevador. */
export function FloorRail({
  floors,
  current,
  onSelect,
}: {
  floors: readonly Floor[];
  current?: Floor;
  onSelect: (floor: Floor) => void;
}) {
  const c = useTheme().colors;
  const list = useRef<ScrollViewInstance>(null);
  /** O que se vê da lista. */
  const seen = useRef({ top: 0, height: 0 });
  const shown = [...floors].sort((a, b) => level(b) - level(a));
  const index = shown.indexOf(current ?? 'T');
  function centre(animated: boolean) {
    const y = index * ITEM + PADDING - (seen.current.height - ITEM) / 2;
    list.current?.scrollTo({ y: Math.max(0, y), animated });
  }
  // o andar veio da busca e está fora da vista: a lista vai até ele
  useEffect(() => {
    const { top, height } = seen.current;
    const y = index * ITEM + PADDING;
    if (height && (y < top || y + ITEM > top + height)) centre(true);
  }, [index]);
  return (
    <Rail>
      <ScrollView
        ref={list}
        accessibilityLabel="Andares"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: PADDING }}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          seen.current.top = nativeEvent.contentOffset.y;
        }}
        onLayout={({ nativeEvent }) => {
          seen.current.height = nativeEvent.layout.height;
          centre(false);
        }}
      >
        {shown.map(floor => (
          <Item
            key={floor}
            $current={floor === current}
            accessibilityRole="button"
            accessibilityLabel={floorLabel(floor)}
            accessibilityState={{ selected: floor === current }}
            hitSlop={{ left: PADDING, right: PADDING }}
            onPress={() => onSelect(floor)}
          >
            <Text
              weight="semibold"
              tabular
              color={floor === current ? c.onFill : c.accent}
            >
              {shortLabel(floor)}
            </Text>
          </Item>
        ))}
      </ScrollView>
    </Rail>
  );
}
