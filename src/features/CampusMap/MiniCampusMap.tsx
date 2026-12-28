import React, { useMemo, useState } from 'react';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import styled, { useTheme } from 'styled-components/native';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import {
  frameCamera,
  type Camera,
} from '@root/modules/campus-map/domain/geometry';
import type { CampusAtlas, Point } from '@root/modules/campus-map/domain/types';
import { campusGeometry, roofPoint } from './campusGeometry';
import { HaloText } from './MapText';
import { MapUnit } from './mapRaster';
import { Scene } from './Scene';

const Frame = styled.View<{ $height: number }>`
  height: ${({ $height }) => $height}px;
  overflow: hidden;
  border-width: ${({ theme }) => theme.borders.hairline}px;
  border-color: ${({ theme }) => theme.colors.rule};
  border-radius: ${({ theme }) => theme.radii.xl}px;
  border-top-right-radius: 0px;
  background-color: ${({ theme }) => theme.campusMap.ground};
`;

/** O norte, no canto de cima à direita: o que vai por cima desvia dele. */
export const NORTH_MARK = { width: 30, height: 40 };

type Box = { x: number; y: number; width: number; height: number };
const LETTER = 16;

/** O meio da letra de cada bloco, no telhado dele, em dp. */
function blockLetters(atlas: CampusAtlas, camera: Camera, width: number) {
  const unit = camera.width / width;
  return atlas.blocks.map(({ id }) => {
    const place = atlas.places.find(item => item.block === id && !item.floor);
    const [x, y] = roofPoint(atlas, place?.point ?? [0, 0]);
    return { id, x: (x - camera.x) / unit, y: (y - camera.y) / unit };
  });
}

type Props = {
  height: number;
  /** O que precisa caber, em metros do atlas. */
  points: readonly Point[];
  /** A folga em volta deles, em dp. */
  padding: number;
  accessibilityLabel: string;
  /** Uma figura só, sem nada para tocar. */
  image?: boolean;
  /**
   * O que vai por cima do desenho; `at` leva um ponto do atlas à tela, e
   * `letters` é onde estão as letras dos blocos.
   */
  children: (view: {
    at: (point: Point) => Point;
    width: number;
    letters: Box[];
  }) => React.ReactNode;
};

/**
 * Um pedaço do Maracanã parado, com o mesmo desenho do Mapa: a São Francisco
 * Xavier embaixo e o Pavilhão no meio.
 */
export function MiniCampusMap({
  height,
  points,
  padding,
  accessibilityLabel,
  image = false,
  children,
}: Props) {
  const { campusMap } = useAppServices();
  const atlas = campusMap.atlas;
  const [width, setWidth] = useState(0);
  const camera = useMemo(
    () =>
      width && points.length
        ? frameCamera(
            points.map(point => roofPoint(atlas, point)),
            { width, height },
            { padding },
          )
        : null,
    [atlas, height, padding, points, width],
  );
  return (
    <Frame
      $height={height}
      onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}
      accessible={image}
      accessibilityRole={image ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {camera ? (
        <>
          <Drawing
            atlas={atlas}
            camera={camera}
            width={width}
            height={height}
          />
          {children({
            width,
            at: point => {
              const [x, y] = roofPoint(atlas, point);
              const unit = camera.width / width;
              return [(x - camera.x) / unit, (y - camera.y) / unit];
            },
            letters: blockLetters(atlas, camera, width).map(({ x, y }) => ({
              x: x - LETTER / 2,
              y: y - LETTER / 2,
              width: LETTER,
              height: LETTER,
            })),
          })}
        </>
      ) : null}
    </Frame>
  );
}

/** Só muda com o enquadramento: escolher um pino não refaz o desenho. */
const Drawing = React.memo(function Drawing({
  atlas,
  camera,
  width,
  height,
}: {
  atlas: CampusAtlas;
  camera: Camera;
  width: number;
  height: number;
}) {
  const theme = useTheme(),
    c = theme.colors;
  const unit = camera.width / width;
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <G
        transform={`matrix(${1 / unit} 0 0 ${1 / unit} ${-camera.x / unit} ${-camera.y / unit})`}
      >
        <MapUnit.Provider value={unit}>
          <Scene scenery={campusGeometry(atlas)} />
        </MapUnit.Provider>
      </G>
      {blockLetters(atlas, camera, width).map(({ id, x, y }) => (
        <HaloText
          key={id}
          x={x}
          y={y}
          size={13}
          color={c.accent}
          halo={theme.campusMap.roof}
        >
          {id}
        </HaloText>
      ))}
      <G transform={`translate(${width - 18} 17)`}>
        <Path
          d="M0 -7L-5 7L0 3L5 7Z"
          fill={c.accent}
          transform={`rotate(${-atlas.north})`}
        />
      </G>
      <SvgText
        x={width - 18}
        y={36}
        fontFamily={theme.fonts.semibold}
        fontSize={10}
        textAnchor="middle"
        fill={c.inkMuted}
      >
        N
      </SvgText>
    </Svg>
  );
});
