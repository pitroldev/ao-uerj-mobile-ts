import React, { useState } from 'react';
import { Keyboard } from 'react-native';
import { Button, ChipGroup, FilterChip, type IconName } from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { useBackHandler } from '@root/hooks/useBackHandler';
import { campusOf } from '@root/modules/campus/domain/campus';
import type { SmallCampus } from '@root/modules/campus-map/domain/mappedCampus';
import {
  normalizeLocation,
  parseClassLocations,
  type ClassLocation,
} from '@root/modules/campus-map/domain/parseLocation';
import {
  SAO_GONCALO_ROOMS,
  searchRooms,
  type KnownRoom,
} from '@root/modules/campus-map/domain/saoGoncalo';
import { searchPlaces } from '@root/modules/campus-map/domain/searchPlaces';
import type {
  Point,
  SmallCampusAtlas,
  SmallCampusPlace,
} from '@root/modules/campus-map/domain/types';
import { Scene } from '@features/CampusMap/Scene';
import { buildingAt } from '@features/CampusMap/scenery';
import { MapAbout } from './MapAbout';
import { MapCardFrame, MapCardHeader } from './MapCard';
import { openWalkingRoute } from './mapLinks';
import {
  MapResults,
  MapSearchBar,
  useMapSearch,
  type MapResult,
} from './MapSearch';
import { MapStage } from './MapStage';
import {
  smallCampusGeometry,
  smallCampusMarks,
  smallCampusOverview,
  smallCampusReach,
  smallPlaceFrame,
} from './smallCampusGeometry';

const FILTERS: Record<string, string[]> = {
  Prédios: ['predios', 'bibliotecas'],
  Portões: ['portoes'],
  Transporte: ['transporte'],
};
const FILTER_NAMES = Object.keys(FILTERS);
const NO_FILTERS: string[] = [];

/** O que está aberto: um lugar ou uma sala dentro dele. */
type Choice = { place: SmallCampusPlace; name: string; detail: string };

const iconOf = ({ category }: SmallCampusPlace): IconName =>
  category === 'bibliotecas'
    ? 'menu_book'
    : category === 'transporte'
      ? 'directions_bus'
      : 'location_on';

const ofPlace = (place: SmallCampusPlace): Choice => ({
  place,
  name: place.name,
  detail: place.subtitle,
});

/** Um local da aula neste mapa ("Sala 178", no Bloco A), ou nada. */
function ofLocation(
  atlas: SmallCampusAtlas,
  { label, result }: ClassLocation,
): Choice[] {
  if (result.kind !== 'elsewhere' || result.campus !== atlas.campus) return [];
  const { spot } = result;
  const place = atlas.places.find(({ id }) => id === spot?.place);
  if (!spot || !place) return [];
  return [
    normalizeLocation(label) === normalizeLocation(place.name)
      ? ofPlace(place)
      : { place, name: label, detail: spot.label },
  ];
}

/** As salas primeiro, como no mapa do Maracanã; depois, os lugares. */
function choicesFor(
  atlas: SmallCampusAtlas,
  query: string,
  filter?: string,
): (Choice & { key: string; icon: IconName })[] {
  const inRoom = ({ code, place: id, label }: KnownRoom) => {
    const place = atlas.places.find(item => item.id === id);
    return place
      ? [
          {
            key: `sala-${code}`,
            place,
            name: `Sala ${code}`,
            detail: label,
            icon: 'location_on' as const,
          },
        ]
      : [];
  };
  return [
    ...(filter ? [] : searchRooms(query).flatMap(inRoom)),
    ...searchPlaces(
      atlas.places,
      query,
      filter ? FILTERS[filter] : NO_FILTERS,
    ).map(place => ({
      ...ofPlace(place),
      key: place.id,
      icon: iconOf(place),
    })),
  ];
}

type Props = {
  campus: SmallCampus;
  /** O local de uma aula, como o portal escreve. */
  location?: string;
  subjectId?: string;
  /** Troca o campus do mapa. */
  campusChip: React.ReactNode;
  /** O voltar do Android leva à tela de onde o mapa foi aberto. */
  onBack?: () => void;
};

type View = {
  choice?: Choice;
  /** Muda a cada escolha; o toque no desenho não tira a câmera do lugar. */
  visit: number;
  onMap: boolean;
};

/**
 * O mapa de um campus com poucos prédios: achar o bloco da sala, um prédio, o
 * portão ou o ponto de ônibus, e o caminho até lá num mapa de fora.
 */
export function SmallCampusMap({
  campus,
  location,
  subjectId,
  campusChip,
  onBack,
}: Props) {
  const { campusMap } = useAppServices();
  const atlas = campusMap.small(campus);
  // os locais da aula que o mapa mostra; o primeiro abre escolhido
  const [targets] = useState(() =>
    parseClassLocations(location, subjectId).flatMap(part =>
      ofLocation(atlas, part),
    ),
  );
  const [view, setView] = useState<View>({
    choice: targets.at(0),
    visit: 0,
    onMap: false,
  });
  const { choice, visit, onMap } = view;
  const search = useMapSearch();
  const [aboutOpen, setAboutOpen] = useState(false);

  function choose(next?: Choice, fromMap = false) {
    search.close();
    setView(({ visit: last }) => ({
      choice: next,
      visit: last + 1,
      onMap: fromMap,
    }));
  }
  function choosePlace(id?: string) {
    const place = atlas.places.find(item => item.id === id);
    if (place) choose(ofPlace(place), true);
  }
  function choosePoint(point: Point) {
    choosePlace(buildingAt(smallCampusGeometry(atlas), point));
  }

  const choices = search.searching
    ? choicesFor(atlas, search.query, search.filter)
    : [];
  const results: MapResult[] = choices.map(item => ({
    key: item.key,
    title: item.name,
    detail: item.detail,
    icon: item.icon,
    choose: () => choose(item),
  }));
  function submit() {
    if (choices.length === 1) choose(choices[0]);
    else Keyboard.dismiss();
  }
  useBackHandler(
    () => {
      if (search.searching) search.close();
      else if (onBack) onBack();
      else choose();
    },
    search.searching || Boolean(choice) || Boolean(onBack),
  );

  const selected = choice?.place.id;
  const marks = smallCampusMarks(atlas, selected);
  const overview = smallCampusOverview(atlas);
  const mark = marks.find(({ id }) => id === selected);
  const frame = selected
    ? smallPlaceFrame(atlas, selected)
    : { points: overview };

  return (
    <ScreenPanel scroll={false} padded={false} testID="small-campus-map-screen">
      <MapStage
        testID="small-campus-map"
        accessibilityLabel={`Mapa do campus ${campusOf(campus).name}, com o norte para cima`}
        north={0}
        credit="© OpenStreetMap"
        onCredit={() => setAboutOpen(true)}
        aim={{
          ...frame,
          key: String(visit),
          reveal: onMap && mark ? [mark.point] : undefined,
        }}
        whole={overview}
        within={smallCampusReach(atlas)}
        nearest={0.25}
        scene={
          <Scene
            scenery={smallCampusGeometry(atlas)}
            building={selected}
            streets={atlas.streetLabels}
            marks={marks}
          />
        }
        sceneKey="campus"
        marks={marks}
        streets={atlas.streetLabels}
        onMark={choosePlace}
        onPoint={choosePoint}
        top={
          <MapSearchBar
            search={search}
            filters={choice && !search.searching ? NO_FILTERS : FILTER_NAMES}
            campusChip={campusChip}
            onSubmit={submit}
          />
        }
        results={
          search.searching ? (
            <MapResults
              results={results}
              empty={
                /\d/.test(search.query)
                  ? 'O mapa ainda não tem esta sala. Procure pelo bloco.'
                  : 'Nenhum lugar encontrado. Tente o nome ou a sala.'
              }
            />
          ) : undefined
        }
        card={
          choice ? (
            <MapCardFrame>
              {targets.length > 1 ? (
                <ChipGroup layout="scroll" accessibilityLabel="Locais da aula">
                  {targets.map(target => (
                    <FilterChip
                      key={target.name}
                      label={target.name}
                      selected={choice.name === target.name}
                      onPress={() => choose(target)}
                    />
                  ))}
                </ChipGroup>
              ) : null}
              <MapCardHeader
                title={choice.name}
                detail={choice.detail}
                onClose={() => choose()}
              />
              <Button
                label="Como chegar"
                icon="open_in_new"
                iconPosition="end"
                onPress={() => openWalkingRoute(choice.place.coordinate)}
              />
            </MapCardFrame>
          ) : undefined
        }
      />
      <MapAbout
        visible={aboutOpen}
        version={atlas.version}
        notes={[
          'Os prédios, as ruas, os portões e os pontos de ônibus são do OpenStreetMap, feito por voluntários. O que não estiver certo pode ser corrigido lá.',
          'A altura de cada prédio segue o número de andares.',
          'A busca só tem as salas que uma página da UERJ cita com o bloco.',
        ]}
        sources={[
          ...atlas.sources,
          ...SAO_GONCALO_ROOMS.map(({ source }) => source),
        ]}
        onClose={() => setAboutOpen(false)}
      />
    </ScreenPanel>
  );
}
