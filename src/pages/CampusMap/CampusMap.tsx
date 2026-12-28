import React, { useState } from 'react';
import { Keyboard } from 'react-native';
import { Button, ChipGroup, FilterChip, type IconName } from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useAppServices } from '@root/app/providers/AppServicesProvider';
import { useBackHandler } from '@root/hooks/useBackHandler';
import type { NoticeStatus } from '@root/modules/campus-now/domain/campusNow';
import { KIND_TEXT } from '@root/modules/campus-now/presentation/campusNowText';
import { mapPoint } from '@root/modules/campus-map/domain/geometry';
import {
  floorLabel,
  parseClassLocations,
  type ClassLocation,
} from '@root/modules/campus-map/domain/parseLocation';
import type {
  Block,
  Entrance,
  Floor,
  Place,
  Point,
  RoomLocation,
  Source,
} from '@root/modules/campus-map/domain/types';
import { useCurrentCampus } from '@features/CampusNow/CampusContext';
import { campusGeometry, roofPoint } from '@features/CampusMap/campusGeometry';
import type { MapMark } from '@features/CampusMap/placeMarks';
import { buildingAt } from '@features/CampusMap/scenery';
import { BusLinesSheet, BusLineTags } from './BusStopLines';
import {
  campusExtent,
  campusOverview,
  campusReach,
  floorFrame,
  pavilionFrame,
  placeFrame,
  roomFrame,
  stepFrame,
} from './campusAim';
import { blockPlace, campusMarks, campusStreets, shapeOf } from './campusMarks';
import { CampusScene, type SceneRoute } from './CampusScene';
import {
  doorOnTop,
  floorDrawing,
  flagPoint,
  floorPoint,
  isInRoom,
  roomAt,
  roomCorners,
  roomsNumbered,
  type RoomShape,
} from './floorGeometry';
import { FloorRail } from './FloorRail';
import { brDate, MapAbout } from './MapAbout';
import { MapCardFrame, MapCardHeader } from './MapCard';
import { openWalkingRoute } from './mapLinks';
import type { MapAim, MapFrame } from './mapMotion';
import { MapNotices, noticePlaceId } from './MapNotices';
import {
  MapResults,
  MapSearchBar,
  useMapSearch,
  type MapResult,
} from './MapSearch';
import { MapStage } from './MapStage';
import { RouteGuide } from './RouteGuide';

const FILTERS: Record<string, string> = {
  Prédios: 'predios',
  Bibliotecas: 'bibliotecas',
  RU: 'alimentacao',
  Portões: 'portoes',
  Atendimento: 'servicos',
  Transporte: 'transporte',
  Cultura: 'cultura',
};
const FILTER_NAMES = Object.keys(FILTERS);
const NO_FILTERS: string[] = [];
const SOURCES: Source[] = [
  {
    title: 'UERJ · mapa do campus',
    url: 'https://www.prefeitura.uerj.br/campus-maracana',
  },
  {
    title: 'UERJ/DAENG · planta do 9º andar do D (2024)',
    url: 'https://pncp.gov.br/pncp-api/v1/orgaos/42498600000171/compras/2024/8397/arquivos/8',
  },
  {
    title: 'Prefeitura do Rio / IPP · Data.Rio',
    url: 'https://www.arcgis.com/home/item.html?id=124f1607b57d4292af5c0dfc2ff8572c',
  },
  {
    title: 'Licença CC BY 4.0 · geometrias do IPP',
    url: 'https://creativecommons.org/licenses/by/4.0/deed.pt-br',
  },
  {
    title: '© contribuidores do OpenStreetMap · ODbL',
    url: 'https://www.openstreetmap.org/copyright',
  },
];

/** Boas notícias: o selo delas não é vermelho. */
const GOOD_NEWS: readonly NoticeStatus[] = ['no_queue', 'short_queue'];

/** O que está escolhido: um lugar, uma sala ou só um andar aberto. */
type Selection = {
  place?: Place;
  room?: RoomLocation;
  /** O andar aberto no Pavilhão; sem ele, o prédio inteiro. */
  floor?: Floor;
  /** De qual local da aula veio. */
  target?: number;
};
/**
 * Como a câmera responde: vai até a escolha; fica onde está, se ela já
 * aparece (o toque no desenho); ou não se mexe (a troca de andar).
 */
type Focus = 'go' | 'reveal' | 'stay';
type View = {
  selection: Selection;
  focus: Focus;
  /** Muda a cada escolha: a câmera responde uma vez a cada uma. */
  visit: number;
};
const NOTHING: Selection = {};
const STAY: Point[] = [];

/** A sala de um lugar do atlas (secretaria, laboratório), quando há. */
function roomOfPlace(next: Place): RoomLocation | undefined {
  return next.room &&
    next.floor &&
    (next.building === 'pjlf' || next.building === 'haroldinho')
    ? {
        kind: 'room',
        building: next.building,
        code: next.room,
        block: next.block,
        floor: next.floor,
      }
    : undefined;
}
const ofRoom = (room: RoomLocation): Selection => ({
  room,
  floor: room.building === 'pjlf' ? room.floor : undefined,
});
/** Um lugar do atlas; `room`, a sala dentro dele (o LEE 09 no LEE). */
const ofPlace = (place: Place, room = roomOfPlace(place)): Selection => ({
  place,
  room,
  floor: place.building === 'pjlf' ? (room?.floor ?? place.floor) : undefined,
});

const iconOf = ({ category, busStop }: Place): IconName =>
  category === 'bibliotecas'
    ? 'menu_book'
    : busStop
      ? 'directions_bus'
      : 'location_on';

/** O mapa do Maracanã: o campus, os andares do Pavilhão e o caminho. */
export function MapScreen({
  initialLocation,
  initialPlace,
  campusChip,
  onBack,
}: {
  initialLocation?: string;
  /** O id de um lugar do atlas, já escolhido (o ponto de encontro). */
  initialPlace?: string;
  /** Troca o campus do mapa. */
  campusChip?: React.ReactNode;
  /** O voltar do Android leva à tela de onde o mapa foi aberto. */
  onBack?: () => void;
}) {
  const { campusMap } = useAppServices();
  const atlas = campusMap.atlas;
  const notices = useCurrentCampus()?.notices;
  /**
   * O lugar do atlas e a sala de um local da aula. Fica antes do primeiro
   * uso: declarada depois, o React Compiler desiste da tela inteira, e cada
   * mudança de estado (abrir uma folha, digitar) refaz o mapa todo.
   */
  function resolve({ result }: ClassLocation): Selection | null {
    if (result.kind === 'room') return ofRoom(result);
    if (result.kind !== 'place') return null;
    const found = atlas.places.find(p => p.id === result.id)!;
    // a área sem a sala da aula (DIR01): o andar, procurando nas placas
    if (result.area && result.block && result.building === 'pjlf')
      return ofPlace(found, {
        kind: 'room',
        building: 'pjlf',
        code: '',
        floor: result.floor,
        block: result.block,
        name: result.label,
      });
    // o LEE 09 é a sala dele; sem número, a sala do lugar
    return ofPlace(found, campusMap.labRoom(result) ?? roomOfPlace(found));
  }
  // os locais da aula que o mapa encontra (o portal junta vários num texto:
  // "Sala 5.098/F (…) / LEE 09 (…)"); o primeiro abre selecionado
  const [targets] = useState(() =>
    parseClassLocations(initialLocation).filter(
      ({ result }) =>
        result.kind === 'room' ||
        (result.kind === 'place' && atlas.places.some(p => p.id === result.id)),
    ),
  );
  const [view, setView] = useState<View>(() => {
    const first = targets[0] ? resolve(targets[0]) : null;
    const asked = initialPlace
      ? atlas.places.find(p => p.id === initialPlace)
      : undefined;
    return {
      selection: first
        ? { ...first, target: 0 }
        : asked
          ? ofPlace(asked)
          : NOTHING,
      focus: 'go',
      visit: 0,
    };
  });
  const search = useMapSearch(targets.length ? '' : initialLocation);
  const [entrance, setEntrance] = useState<Entrance>('metro');
  /** O passo do caminho na tela, com o caminho aberto. */
  const [step, setStep] = useState<number>();
  const [sheet, setSheet] = useState<'sources' | 'lines'>();

  const { place, room, floor, target } = view.selection;
  const block = room?.block ?? place?.block;
  const pavilion = (room ?? place)?.building === 'pjlf';
  const activePlace =
    place ??
    (room
      ? atlas.places.find(
          p => p.id === (block ? blockPlace(block) : room.building),
        )
      : undefined);
  const orientation =
    room || place
      ? campusMap.orientation((room ?? place)!, entrance)
      : undefined;
  const steps = orientation?.steps ?? [];
  const current = step === undefined ? undefined : steps[step];

  // a sala com nome ("LEE 09"): a porta não tem fonte, a posição sai da ordem
  const named = room?.name;
  // um lugar da aula sem a sala exata (Direito, Oceanografia, COART)
  const chosenTarget = target === undefined ? undefined : targets[target];
  const inexact =
    chosenTarget?.result.kind === 'place' && chosenTarget.result.id !== 'lee';
  const needsBlock = Boolean(room && pavilion && !room.block);
  const title =
    named ??
    (place?.id === 'pjlf' && floor ? floorLabel(floor) : place?.name) ??
    (room ? `Sala ${room.code}${block ? ` ${block}` : ''}` : '');
  const detail = room
    ? [
        floorLabel(room.floor),
        block
          ? `Bloco ${block}`
          : room.building === 'haroldinho'
            ? 'Haroldinho'
            : 'Escolha o bloco',
        ...(place && !named && !inexact && room.code
          ? [`Sala ${room.code}`]
          : []),
      ].join(' · ')
    : place?.id === 'pjlf' && floor
      ? place.name
      : floor
        ? floorLabel(floor)
        : place?.subtitle;
  const note = inexact
    ? 'A sala exata não vem no portal: confira no andar.'
    : named
      ? 'Pela ordem dos LEE (o 1 é a 5116) · confira a porta.'
      : room
        ? block && orientation?.confidence
        : floor
          ? // no térreo e no semienterrado, a planta só tem as salas do F
            `Toque numa sala${/^\d/.test(floor) ? '' : ' do Bloco F'} para ver o caminho até ela.`
          : pavilion
            ? 'Escolha um andar para ver as salas.'
            : undefined;

  const shownFloor = current ? current.floor : floor;
  const chosen: RoomShape | undefined =
    orientation?.room && block ? { block, ...orientation.room } : undefined;
  const candidates =
    needsBlock && room && floor ? roomsNumbered(atlas, room.code, floor) : [];
  function choose(selection: Selection, focus: Focus = 'go') {
    search.close();
    setStep(undefined);
    setView(({ visit }) => ({ selection, focus, visit: visit + 1 }));
  }
  function reset() {
    choose(NOTHING);
  }
  /** Outro local da mesma aula. */
  function chooseTarget(index: number) {
    const next = resolve(targets[index]);
    if (next) choose({ ...next, target: index });
  }
  function chooseBlock(next: Block, focus: Focus) {
    // faltava só o bloco da sala, ou é o dela mesmo
    if (room && pavilion && (!room.block || room.block === next)) {
      choose(ofRoom({ ...room, block: next }), room.block ? focus : 'go');
      return;
    }
    const found = atlas.places.find(p => p.id === blockPlace(next))!;
    choose(ofPlace({ ...found, floor }), focus);
  }
  function openFloor(next: Floor) {
    const known = atlas.blocks.some(
      ({ id, floors }) => id === block && floors.includes(next),
    );
    const found = atlas.places.find(
      p => p.id === (block && known ? blockPlace(block) : 'pjlf'),
    )!;
    // com um andar já aberto, só o desenho troca
    choose(ofPlace({ ...found, floor: next }), floor ? 'stay' : 'go');
  }
  function chooseMark(id: string) {
    if (current) return;
    const letter = atlas.blocks.find(item => blockPlace(item.id) === id);
    const found = atlas.places.find(p => p.id === id);
    if (letter) chooseBlock(letter.id, 'reveal');
    else if (found) choose(ofPlace(found), 'reveal');
    // a placa de uma das salas possíveis, quando falta o bloco
    else if (room && !room.block) {
      const option = atlas.blocks.find(item => `sala-${item.id}` === id);
      if (option) chooseBlock(option.id, 'go');
    }
  }
  /** O toque no desenho: uma sala do andar aberto ou um prédio. */
  function choosePoint(point: Point) {
    if (current) return;
    if (floor) {
      // a escolhida pode estar por cima de outra: a posição dela é deduzida
      if (chosen && isInRoom(chosen, floor, point)) return;
      const option = candidates.find(item => isInRoom(item, floor, point));
      if (option) {
        chooseBlock(option.block, 'go');
        return;
      }
      const found = roomAt(atlas, floor, point);
      if (found) {
        choose(
          found.place
            ? ofPlace(found.place)
            : ofRoom({
                kind: 'room',
                building: 'pjlf',
                code: found.code,
                floor,
                block: found.block,
              }),
          'reveal',
        );
        return;
      }
    }
    const { solids, flats, parts } = campusGeometry(atlas);
    // com um andar aberto, o resto do Pavilhão não está ali
    const standing = floor
      ? solids.filter(item => !parts.includes(item))
      : solids;
    const id = buildingAt({ solids: standing, flats }, point);
    const letter = atlas.blocks.find(item => id === `bloco-${item.id}`);
    const found = atlas.places.find(p => p.id === id);
    if (letter) chooseBlock(letter.id, 'reveal');
    else if (found) choose(ofPlace(found), 'reveal');
  }

  /* o desenho */
  const rooms =
    shownFloor && shownFloor === room?.floor
      ? { chosen, candidates }
      : undefined;
  const badges = new Map<string, MapMark['badge']>();
  for (const notice of notices ?? []) {
    const id = noticePlaceId(notice);
    const good = GOOD_NEWS.includes(notice.status);
    // um problema no lugar vem antes de uma notícia boa
    if (id && (!badges.has(id) || (badges.get(id)?.good && !good)))
      badges.set(id, { icon: KIND_TEXT[notice.kind].icon, good });
  }
  const flags: MapMark[] = !rooms
    ? []
    : chosen
      ? [
          {
            id: 'sala',
            kind: 'flag',
            point: flagPoint(chosen, room!.floor),
            label: named ?? room!.code,
            name: title,
            selected: true,
            below: doorOnTop(chosen),
          },
        ]
      : candidates.map(option => ({
          id: `sala-${option.block}`,
          kind: 'flag',
          point: flagPoint(option, room!.floor),
          label: option.block,
          name: `Sala ${room!.code} do Bloco ${option.block}`,
          below: doorOnTop(option),
        }));
  // no primeiro passo, o portão por onde se entra
  const gate =
    current && !current.floor
      ? atlas.places.find(
          p => p.id === (entrance === 'metro' ? 'portao-metro' : 'portao-sfx'),
        )
      : undefined;
  const marks = campusMarks(atlas, {
    floor: shownFloor,
    selected: gate ?? activePlace,
    badges,
    flags,
  });
  const raised = (path: readonly Point[]) =>
    shownFloor ? path.map(point => floorPoint(point, shownFloor)) : undefined;
  const wholeRoute =
    shownFloor && shownFloor === room?.floor
      ? raised(orientation?.route ?? [])
      : undefined;
  const route: SceneRoute = !current
    ? { inside: wholeRoute }
    : current.floor
      ? { inside: wholeRoute, stretch: raised(current.path) }
      : { outside: current.path.map(mapPoint) };

  /* a câmera */
  const overview = campusOverview(atlas);
  const frame: MapFrame = current
    ? stepFrame(atlas, current)
    : floor
      ? chosen
        ? roomFrame(chosen, orientation?.route ?? [], floor)
        : floorFrame(atlas, `${floor}/${block ?? ''}`)
      : !activePlace
        ? { points: overview }
        : pavilion
          ? pavilionFrame(atlas)
          : placeFrame(atlas, activePlace);
  const seen = !activePlace
    ? STAY
    : floor && chosen
      ? roomCorners(chosen, floor)
      : floor && block
        ? floorDrawing(atlas, floor)
            .letters.filter(letter => letter.block === block)
            .map(({ at }) => at)
        : [roofPoint(atlas, activePlace.point)];
  const aim: MapAim = {
    ...frame,
    key: current ? `${view.visit}/${entrance}/${step}` : String(view.visit),
    reveal:
      current || view.focus === 'go'
        ? undefined
        : view.focus === 'stay'
          ? STAY
          : seen,
  };

  /* a busca */
  const parsed = campusMap.locate(search.query);
  const parsedPlace =
    parsed.kind === 'place'
      ? atlas.places.find(p => p.id === parsed.id)
      : undefined;
  // "LEE 13" na busca: a sala do LEE 13, não a do LEE
  const parsedSelection =
    parsed.kind === 'room'
      ? ofRoom(parsed)
      : parsed.kind === 'place' && parsedPlace
        ? ofPlace(
            parsedPlace,
            campusMap.labRoom(parsed) ?? roomOfPlace(parsedPlace),
          )
        : undefined;
  const matches = search.searching
    ? campusMap.search(
        search.query,
        search.filter ? FILTERS[search.filter] : undefined,
      )
    : [];
  const results: MapResult[] = matches.map(item => ({
    key: item.id,
    title: item.name,
    detail: item.subtitle || undefined,
    icon: iconOf(item),
    choose: () => choose(ofPlace(item)),
  }));
  if (parsedSelection && !search.filter)
    results.unshift({
      key: 'sala',
      title:
        parsed.kind === 'room'
          ? `Sala ${parsed.code}${parsed.block ? ` ${parsed.block}` : ''}`
          : parsed.kind === 'place'
            ? parsed.label
            : '',
      detail:
        parsed.kind === 'room'
          ? `${floorLabel(parsed.floor)} · ${parsed.building === 'haroldinho' ? 'Haroldinho' : parsed.block ? `Bloco ${parsed.block}` : 'Selecione o bloco'}`
          : `${parsedPlace?.name} · ${parsedPlace?.subtitle}`,
      icon: 'location_on',
      testID: 'room-result',
      choose: () => choose(parsedSelection),
    });
  const empty =
    parsed.kind === 'invalid'
      ? parsed.message
      : parsed.kind === 'virtual'
        ? 'Aula virtual · não há local físico.'
        : parsed.kind === 'empty' && search.query
          ? 'O local da aula não foi informado.'
          : 'Nenhum lugar encontrado. Tente o nome ou a sala com o bloco.';
  function submit() {
    if (parsedSelection) choose(parsedSelection);
    else if (matches.length === 1) choose(ofPlace(matches[0]));
    else Keyboard.dismiss();
  }

  const selected = Boolean(activePlace);
  useBackHandler(
    () => {
      if (current) setStep(undefined);
      else if (search.searching) search.close();
      else if (onBack) onBack();
      else reset();
    },
    Boolean(current) || search.searching || selected || Boolean(onBack),
  );

  return (
    <ScreenPanel scroll={false} padded={false} testID="campus-map-screen">
      <MapStage
        testID="campus-map"
        accessibilityLabel={
          shownFloor
            ? `Planta do Pavilhão João Lyra Filho, ${floorLabel(shownFloor)}`
            : 'Mapa do campus Maracanã, com os prédios, os portões e as ruas'
        }
        north={-atlas.north}
        credit="IPP / Data.Rio · © OpenStreetMap"
        onCredit={() => setSheet('sources')}
        aim={aim}
        whole={overview}
        within={campusReach(atlas)}
        extent={campusExtent(atlas)}
        scene={
          <CampusScene
            atlas={atlas}
            floor={shownFloor}
            building={activePlace && shapeOf(activePlace)}
            rooms={rooms}
            route={route}
            marks={marks}
          />
        }
        sceneKey={shownFloor ?? 'campus'}
        marks={marks}
        streets={campusStreets(atlas)}
        onMark={chooseMark}
        onPoint={choosePoint}
        top={
          current ? undefined : (
            <MapSearchBar
              search={search}
              filters={
                selected && !search.searching ? NO_FILTERS : FILTER_NAMES
              }
              campusChip={campusChip}
              onSubmit={submit}
            />
          )
        }
        results={
          search.searching ? (
            <MapResults results={results} empty={empty} />
          ) : undefined
        }
        side={
          current || (selected && !pavilion) ? undefined : selected ? (
            <FloorRail
              floors={atlas.blocks.find(({ id }) => id === 'F')!.floors}
              current={floor}
              onSelect={openFloor}
            />
          ) : (
            <Button
              label="Andares"
              icon="layers"
              variant="outline"
              size="sm"
              onPress={() => openFloor('T')}
            />
          )
        }
        tallSide={!current && pavilion}
        card={
          current ? (
            <RouteGuide
              destination={title}
              steps={steps}
              current={step!}
              entrance={entrance}
              onEntrance={setEntrance}
              onStep={setStep}
              onClose={() => setStep(undefined)}
            />
          ) : activePlace ? (
            <MapCardFrame>
              {targets.length > 1 ? (
                <ChipGroup layout="scroll" accessibilityLabel="Locais da aula">
                  {targets.map((item, index) => (
                    <FilterChip
                      key={`${item.label}-${index}`}
                      label={item.label}
                      selected={target === index}
                      onPress={() => chooseTarget(index)}
                    />
                  ))}
                </ChipGroup>
              ) : null}
              <MapCardHeader
                title={title}
                detail={detail}
                note={note}
                onClose={reset}
              />
              {needsBlock ? (
                <ChipGroup accessibilityLabel="Bloco da sala">
                  {atlas.blocks
                    .filter(item => item.floors.includes(room!.floor))
                    .map(({ id }) => id)
                    .sort()
                    .map(id => (
                      <FilterChip
                        key={id}
                        label={id}
                        accessibilityLabel={`Selecionar Bloco ${id}`}
                        onPress={() => chooseBlock(id, 'go')}
                      />
                    ))}
                </ChipGroup>
              ) : null}
              <MapNotices placeId={activePlace.id} floor={floor} />
              {place?.busStop ? (
                <>
                  <BusLineTags lines={place.busStop.lines} />
                  <Button
                    label="Linhas e destinos"
                    icon="arrow_forward"
                    iconPosition="end"
                    onPress={() => setSheet('lines')}
                  />
                </>
              ) : orientation ? (
                // sem bloco nem sala, ainda não há um destino
                needsBlock || (floor && !block) ? null : (
                  <Button
                    label="Como chegar"
                    icon="directions_walk"
                    onPress={() => setStep(0)}
                  />
                )
              ) : (
                <Button
                  label="Como chegar"
                  icon="open_in_new"
                  iconPosition="end"
                  onPress={() => openWalkingRoute(activePlace.coordinate)}
                />
              )}
            </MapCardFrame>
          ) : undefined
        }
      />
      {place?.busStop ? (
        <BusLinesSheet
          visible={sheet === 'lines'}
          place={place}
          transit={atlas.transit}
          onClose={() => setSheet(undefined)}
        />
      ) : null}
      <MapAbout
        visible={sheet === 'sources'}
        version={atlas.version}
        notes={[
          'Os contornos e as alturas dos prédios seguem as medidas do IPP. O trecho do 9º andar do Bloco D segue a planta DAENG de 2024. O lago é um símbolo no pátio A–B, sem contorno ou posição exatos.',
          'Nos demais andares, a posição das salas é calculada pela numeração. O número em cinza é de uma sala sem registro: na dúvida, valem as placas do prédio.',
          `Os pontos de ônibus e as linhas são da Prefeitura do Rio (SMTR): pontos de ${brDate(atlas.transit.stops)}, linhas de ${brDate(atlas.transit.lines)}.`,
          'Geometrias do IPP adaptadas; dados do OpenStreetMap transformados para a vista do campus. Fontes antigas não confirmam obras feitas depois.',
        ]}
        sources={[...(activePlace?.sources ?? []).slice(0, 3), ...SOURCES]}
        onClose={() => setSheet(undefined)}
      />
    </ScreenPanel>
  );
}
