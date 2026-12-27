import React, { useState } from 'react';
import { FlatList, Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'styled-components/native';
import {
  BottomSheet,
  Button,
  ChipGroup,
  FilterChip,
  IconButton,
  ListRow,
  Text,
  TextField,
  type IconName,
} from '@components/ui';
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
  SmallCampusAtlas,
  SmallCampusPlace,
} from '@root/modules/campus-map/domain/types';
import { openLink, openWalkingRoute } from './mapLinks';
import { SmallCampusCanvas } from './SmallCampusCanvas';

const FILTERS = [
  { label: 'Prédios', categories: ['predios', 'bibliotecas'] },
  { label: 'Portões', categories: ['portoes'] },
  { label: 'Transporte', categories: ['transporte'] },
];
const NO_FILTER: string[] = [];

/** O que está aberto: um lugar ou uma sala dentro dele. */
type Choice = { place: SmallCampusPlace; name: string; detail: string };
type Result = Choice & { key: string; icon: IconName };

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
function resultsFor(
  atlas: SmallCampusAtlas,
  query: string,
  categories: readonly string[],
): Result[] {
  const room = ({ code, place: id, label }: KnownRoom): Result[] => {
    const place = atlas.places.find(item => item.id === id);
    return place
      ? [
          {
            key: `sala-${code}`,
            place,
            name: `Sala ${code}`,
            detail: label,
            icon: 'location_on',
          },
        ]
      : [];
  };
  return [
    ...(categories.length ? [] : searchRooms(query).flatMap(room)),
    ...searchPlaces(atlas.places, query, categories).map(place => ({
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
}: Props) {
  const { campusMap } = useAppServices();
  const theme = useTheme(),
    c = theme.colors;
  const insets = useSafeAreaInsets();
  const atlas = campusMap.small(campus);
  // os locais da aula que o mapa mostra; o primeiro abre escolhido
  const [targets] = useState(() =>
    parseClassLocations(location, subjectId).flatMap(part =>
      ofLocation(atlas, part),
    ),
  );
  const [choice, setChoice] = useState<Choice | undefined>(targets[0]);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<string>();
  const [aboutOpen, setAboutOpen] = useState(false);
  const categories =
    FILTERS.find(({ label }) => label === filter)?.categories ?? NO_FILTER;
  const results = resultsFor(atlas, query, categories);

  function closeSearch() {
    Keyboard.dismiss();
    setSearching(false);
    setQuery('');
    setFilter(undefined);
  }
  function choose(next: Choice | undefined) {
    closeSearch();
    setChoice(next);
  }
  function selectOnMap(place: SmallCampusPlace) {
    choose(ofPlace(place));
  }
  useBackHandler(
    () => {
      if (searching) closeSearch();
      else setChoice(undefined);
    },
    searching || Boolean(choice),
  );

  return (
    <ScreenPanel scroll={false} padded={false} testID="small-campus-map-screen">
      <View
        style={[
          styles.search,
          {
            paddingTop: theme.layout.panelPaddingTop,
            paddingHorizontal: theme.layout.gutter,
          },
        ]}
      >
        <View style={styles.row}>
          {searching ? (
            <IconButton
              icon="arrow_back"
              accessibilityLabel="Voltar ao mapa"
              onPress={closeSearch}
            />
          ) : null}
          <TextField
            containerStyle={styles.grow}
            leadingIcon="search"
            placeholder="Sala ou lugar"
            accessibilityLabel="Buscar sala ou lugar"
            value={query}
            clearable
            autoCorrect={false}
            returnKeyType="search"
            onFocus={() => setSearching(true)}
            onChangeText={text => {
              setQuery(text);
              setSearching(true);
              setFilter(undefined);
            }}
            onSubmitEditing={() => {
              if (results.length === 1) choose(results[0]);
              else Keyboard.dismiss();
            }}
          />
        </View>
        {!choice || searching ? (
          <ChipGroup layout="scroll">
            {campusChip}
            {FILTERS.map(({ label }) => (
              <FilterChip
                key={label}
                label={label}
                selected={filter === label}
                onPress={() => {
                  setQuery('');
                  setFilter(filter === label ? undefined : label);
                  setSearching(true);
                  Keyboard.dismiss();
                }}
              />
            ))}
          </ChipGroup>
        ) : null}
      </View>
      {searching ? (
        <FlatList
          data={results}
          keyExtractor={({ key }) => key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text tone="muted" accessibilityLiveRegion="polite">
                {/\d/.test(query)
                  ? 'O mapa ainda não tem esta sala. Procure pelo bloco.'
                  : 'Nenhum lugar encontrado. Tente o nome ou a sala.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <ListRow
              title={item.name}
              subtitle={item.detail}
              leadingIcon={item.icon}
              chevron
              onPress={() => choose(item)}
            />
          )}
        />
      ) : (
        <>
          <SmallCampusCanvas
            atlas={atlas}
            place={choice?.place}
            onSelect={selectOnMap}
          />
          <View
            style={[
              styles.details,
              {
                paddingBottom: Math.max(12, insets.bottom + 8),
                borderTopColor: c.rule,
                backgroundColor: c.surface,
              },
            ]}
          >
            {targets.length > 1 ? (
              <ChipGroup layout="scroll" accessibilityLabel="Locais da aula">
                {targets.map(target => (
                  <FilterChip
                    key={target.name}
                    label={target.name}
                    selected={choice?.name === target.name}
                    onPress={() => setChoice(target)}
                  />
                ))}
              </ChipGroup>
            ) : null}
            <View style={styles.row}>
              <View style={styles.grow}>
                <Text
                  variant="titleS"
                  accessibilityRole="header"
                  numberOfLines={2}
                >
                  {choice?.name ?? `Campus ${campusOf(campus).name}`}
                </Text>
                <Text variant="meta" tone="muted">
                  {choice?.detail ?? atlas.address}
                </Text>
              </View>
              {choice ? (
                <IconButton
                  icon="close"
                  accessibilityLabel="Ver campus inteiro"
                  onPress={() => choose(undefined)}
                />
              ) : (
                <IconButton
                  icon="info"
                  accessibilityLabel="Fontes do mapa"
                  onPress={() => setAboutOpen(true)}
                />
              )}
            </View>
            {choice ? (
              <Button
                label="Como chegar"
                icon="open_in_new"
                iconPosition="end"
                onPress={() => openWalkingRoute(choice.place.coordinate)}
              />
            ) : null}
            <Text variant="caption" tone="muted">
              © OpenStreetMap
            </Text>
          </View>
        </>
      )}
      <BottomSheet
        visible={aboutOpen}
        title="Sobre este mapa"
        onClose={() => setAboutOpen(false)}
      >
        <View style={styles.about}>
          <Text>
            Mapa salvo no app · {atlas.version.split('-').reverse().join('/')}
          </Text>
          <Text tone="muted">
            Os prédios, as ruas, os portões e os pontos de ônibus são do
            OpenStreetMap, feito por voluntários. O que não estiver certo pode
            ser corrigido lá.
          </Text>
          <Text tone="muted">
            A busca só tem as salas que uma página da UERJ cita com o bloco.
          </Text>
        </View>
        {[
          ...new Map(
            [
              ...atlas.sources,
              ...SAO_GONCALO_ROOMS.map(({ source }) => source),
            ].map(source => [source.url, source]),
          ).values(),
        ].map(({ url, title }) => (
          <ListRow
            key={url}
            title={title}
            external
            onPress={() => openLink(url)}
          />
        ))}
      </BottomSheet>
    </ScreenPanel>
  );
}

const styles = StyleSheet.create({
  search: { gap: 8, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  empty: { padding: 24 },
  details: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1 },
  about: { padding: 20, gap: 12 },
});
