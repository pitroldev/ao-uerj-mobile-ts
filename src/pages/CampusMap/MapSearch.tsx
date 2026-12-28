import React, { useState } from 'react';
import { FlatList, Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styled from 'styled-components/native';
import {
  ChipGroup,
  FilterChip,
  IconButton,
  ListRow,
  Text,
  TextField,
  type IconName,
} from '@components/ui';

/** O que se digitou e o filtro marcado: com um dos dois, a lista cobre o mapa. */
export function useMapSearch(initial = '') {
  const [query, setQuery] = useState(initial);
  const [searching, setSearching] = useState(Boolean(initial));
  const [filter, setFilter] = useState<string>();
  return {
    query,
    searching,
    filter,
    open: () => setSearching(true),
    type: (text: string) => {
      setQuery(text);
      setSearching(true);
      setFilter(undefined);
    },
    /** Marca o filtro, ou desmarca o que já estava. */
    toggle: (name: string) => {
      Keyboard.dismiss();
      setQuery('');
      setSearching(true);
      setFilter(current => (current === name ? undefined : name));
    },
    close: () => {
      Keyboard.dismiss();
      setQuery('');
      setSearching(false);
      setFilter(undefined);
    },
  };
}
type MapSearch = ReturnType<typeof useMapSearch>;

const Bar = styled.View`
  gap: ${({ theme }) => theme.spacing.xs}px;
  padding: ${({ theme }) => theme.layout.panelPaddingTop}px
    ${({ theme }) => theme.layout.gutter}px 0px;
`;

/** A busca por cima do mapa e, com ele livre, o campus e os filtros. */
export function MapSearchBar({
  search,
  filters,
  campusChip,
  onSubmit,
}: {
  search: MapSearch;
  /** Vazio com algo escolhido no mapa. */
  filters: readonly string[];
  campusChip?: React.ReactNode;
  onSubmit: () => void;
}) {
  return (
    <Bar pointerEvents="box-none">
      <View style={styles.row}>
        {search.searching ? (
          <IconButton
            icon="arrow_back"
            accessibilityLabel="Voltar ao mapa"
            onPress={search.close}
          />
        ) : null}
        <TextField
          containerStyle={styles.grow}
          leadingIcon="search"
          placeholder="Sala ou lugar"
          accessibilityLabel="Buscar sala ou lugar"
          value={search.query}
          clearable
          autoCorrect={false}
          returnKeyType="search"
          onFocus={search.open}
          onChangeText={search.type}
          onSubmitEditing={onSubmit}
        />
      </View>
      {filters.length ? (
        <ChipGroup
          layout="scroll"
          fadeColor={search.searching ? undefined : null}
        >
          {campusChip}
          {filters.map(name => (
            <FilterChip
              key={name}
              label={name}
              selected={search.filter === name}
              onPress={() => search.toggle(name)}
            />
          ))}
        </ChipGroup>
      ) : null}
    </Bar>
  );
}

export type MapResult = {
  key: string;
  title: string;
  detail?: string;
  icon: IconName;
  testID?: string;
  choose: () => void;
};

/** As salas e os lugares achados, no lugar do mapa. */
export function MapResults({
  results,
  empty,
}: {
  results: readonly MapResult[];
  /** O que dizer quando não há nenhum. */
  empty: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={results}
      keyExtractor={({ key }) => key}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text tone="muted" accessibilityLiveRegion="polite">
            {empty}
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <ListRow
          title={item.title}
          subtitle={item.detail}
          leadingIcon={item.icon}
          chevron
          testID={item.testID}
          onPress={item.choose}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  empty: { padding: 24 },
});
