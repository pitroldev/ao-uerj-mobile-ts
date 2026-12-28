import { mapPoint } from '@root/modules/campus-map/domain/geometry';
import type {
  Block,
  CampusAtlas,
  Floor,
  Place,
} from '@root/modules/campus-map/domain/types';
import { roofPoint } from '@features/CampusMap/campusGeometry';
import { perAtlas } from '@features/CampusMap/perAtlas';
import type { MapMark, StreetLabel } from '@features/CampusMap/placeMarks';
import { floorDrawing } from './floorGeometry';

type Look = Pick<MapMark, 'kind' | 'label' | 'icon' | 'leftward'>;
const gate = (number: number): Look => ({
  kind: 'pin',
  label: `Portão ${number}`,
  icon: 'door_front',
});

/** O que aparece em volta do Pavilhão, na ordem de quem ganha o espaço. */
const LOOKS: Record<string, Look> = {
  'portao-metro': gate(1),
  'portao-sfx': gate(5),
  metro: { kind: 'pin', label: 'Metrô', icon: 'subway' },
  trem: { kind: 'pin', label: 'Trem', icon: 'train' },
  ru: { kind: 'pin', label: 'Bandejão', icon: 'restaurant' },
  'portao-leste': { ...gate(3), leftward: true },
  'portao-sudeste': { ...gate(4), leftward: true },
  'portao-oeste': gate(6),
  'portao-radial': gate(7),
  haroldinho: { kind: 'building', label: 'Haroldinho' },
  ccot: { kind: 'building', label: 'Centro Cultural' },
  'teatro-odylo': {
    kind: 'building',
    label: 'Teatro',
    icon: 'theater_comedy',
  },
  ginasio: { kind: 'building', label: 'Ginásio', icon: 'sports_basketball' },
  concha: { kind: 'building', label: 'Concha' },
  capela: { kind: 'building', label: 'Capela', icon: 'church' },
};

export const blockPlace = (block: Block) => `bloco-${block.toLowerCase()}`;
/** O contorno do prédio de um lugar, no desenho. */
export const shapeOf = ({ id, block, building }: Place): string =>
  block ? `bloco-${block}` : (building ?? id);

/** Os lugares de fora do Pavilhão: não mudam com a escolha nem com o andar. */
const around = perAtlas((atlas: CampusAtlas): MapMark[] => [
  ...Object.entries(LOOKS).flatMap(([id, look]) => {
    const place = atlas.places.find(item => item.id === id);
    return place
      ? [
          {
            id,
            ...look,
            name: place.name,
            point: roofPoint(atlas, place.point),
          },
        ]
      : [];
  }),
  ...atlas.places
    .filter(place => place.busStop)
    .map(place => ({
      id: place.id,
      kind: 'stop' as const,
      label: place.name.replace(/^Ponto /, '').replace(/ · .*/, ''),
      name: place.name,
      icon: 'directions_bus' as const,
      point: mapPoint(place.point),
    })),
]);

/** As letras no telhado de cada bloco. */
const roofLetters = perAtlas((atlas: CampusAtlas) =>
  atlas.blocks.flatMap(({ id }) => {
    const place = atlas.places.find(item => item.id === blockPlace(id));
    return place ? [{ block: id, at: roofPoint(atlas, place.point) }] : [];
  }),
);

/**
 * Os marcadores do Maracanã: as letras no telhado de cada bloco ou, com um
 * andar aberto, ao lado da planta; e os lugares em volta.
 */
export function campusMarks(
  atlas: CampusAtlas,
  {
    floor,
    selected,
    badges,
    flags = [],
  }: {
    floor?: Floor;
    selected?: Place;
    /** O aviso de cada lugar. */
    badges?: ReadonlyMap<string, MapMark['badge']>;
    /** As placas das salas. */
    flags?: readonly MapMark[];
  },
): MapMark[] {
  const letters = floor
    ? floorDrawing(atlas, floor).letters
    : roofLetters(atlas);
  const chosen = selected?.block ? blockPlace(selected.block) : selected?.id;
  const marks: MapMark[] = [
    ...letters.map(({ block, at }) => ({
      id: blockPlace(block),
      kind: 'letter' as const,
      point: at,
      label: block,
      name: `Bloco ${block}`,
    })),
    ...around(atlas),
  ];
  // um lugar sem marcador próprio (a COART, no Centro Cultural)
  if (
    selected &&
    selected.building !== 'pjlf' &&
    !marks.some(({ id }) => id === chosen)
  )
    marks.push({
      id: selected.id,
      kind: 'pin',
      point: roofPoint(atlas, selected.point),
      label: selected.name,
      name: selected.name,
      icon: 'location_on',
    });
  return [
    ...flags,
    ...marks.map(mark => {
      const badge = badges?.get(mark.id);
      return mark.id === chosen || badge
        ? { ...mark, selected: mark.id === chosen, badge }
        : mark;
    }),
  ];
}

export const campusStreets = perAtlas((atlas: CampusAtlas): StreetLabel[] =>
  atlas.streetLabels.map(label => ({ ...label, point: mapPoint(label.point) })),
);
