import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet, ListRow, Text } from '@components/ui';
import type { Source } from '@root/modules/campus-map/domain/types';
import { openLink } from './mapLinks';

/** "2026-06-03" → "03/06/2026". */
export const brDate = (date: string) => date.split('-').reverse().join('/');

/** De onde vem o mapa, o que ele não garante e os links das fontes. */
export function MapAbout({
  visible,
  version,
  notes,
  sources,
  onClose,
}: {
  visible: boolean;
  /** A data dos dados (AAAA-MM-DD). */
  version: string;
  notes: readonly string[];
  sources: readonly Source[];
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={visible} title="Sobre este mapa" onClose={onClose}>
      <View style={styles.about}>
        <Text>{`Mapa salvo no app · ${brDate(version)}`}</Text>
        {notes.map(note => (
          <Text key={note} tone="muted">
            {note}
          </Text>
        ))}
      </View>
      {[...new Map(sources.map(item => [item.url, item])).values()].map(
        ({ url, title }) => (
          <ListRow
            key={url}
            title={title}
            external
            onPress={() => openLink(url)}
          />
        ),
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  about: { padding: 20, gap: 12 },
});
