import React from 'react';
import type {
  CampusAtlas,
  Floor,
  Point,
} from '@root/modules/campus-map/domain/types';
import {
  campusGeometry,
  pavilionCut,
} from '@features/CampusMap/campusGeometry';
import { Scene } from '@features/CampusMap/Scene';
import type { MapMark } from '@features/CampusMap/placeMarks';
import { campusStreets } from './campusMarks';
import { floorDrawing } from './floorGeometry';
import { FloorPlan, RouteLine, type FloorRooms } from './MapFloor';

/** O caminho, já em metros do desenho. */
export type SceneRoute = {
  /** Do portão ao Pavilhão, por fora. */
  outside?: readonly Point[];
  /** Do elevador à sala, na altura do andar. */
  inside?: readonly Point[];
  /** O trecho do passo de agora, por cima do caminho inteiro. */
  stretch?: readonly Point[];
};

/**
 * O Maracanã em relevo, em metros: com o Pavilhão fechado ou cortado num
 * andar, com a planta no lugar dela.
 */
export const CampusScene = React.memo(function CampusScene({
  atlas,
  floor,
  building,
  rooms,
  route: { outside, inside, stretch } = {},
  marks,
}: {
  atlas: CampusAtlas;
  /** O andar aberto; sem ele, o Pavilhão inteiro. */
  floor?: Floor;
  /** O contorno do prédio escolhido (`bloco-F`, `haroldinho`). */
  building?: string;
  rooms?: FloorRooms;
  route?: SceneRoute;
  marks: readonly MapMark[];
}) {
  return (
    <>
      <Scene
        scenery={campusGeometry(atlas)}
        building={building}
        streets={campusStreets(atlas)}
        marks={marks}
        cut={floor && pavilionCut(atlas, floor)}
      >
        {outside ? <RouteLine points={outside} /> : null}
      </Scene>
      {floor ? (
        <FloorPlan drawing={floorDrawing(atlas, floor)} rooms={rooms} />
      ) : null}
      {inside ? <RouteLine points={inside} faint={Boolean(stretch)} /> : null}
      {stretch ? <RouteLine points={stretch} /> : null}
    </>
  );
});
