import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet, Button, ListRow, Tag, Text } from '@components/ui';
import type { CampusAtlas, Place } from '@root/modules/campus-map/domain/types';
import { brDate } from './MapAbout';
import { openWalkingRoute } from './mapLinks';

type Stop = NonNullable<Place['busStop']>;

/** Linhas do ponto no cartão; as outras ficam na folha. */
const SHOWN = 8;

/** Os números das linhas que param num ponto. */
export function BusLineTags({ lines }: Pick<Stop, 'lines'>) {
  return (
    <View
      style={styles.tags}
      accessible
      accessibilityLabel={`Linhas: ${lines.map(({ code }) => code).join(', ')}`}
    >
      {lines.slice(0, SHOWN).map(({ code }) => (
        <Tag key={code} label={code} />
      ))}
      {lines.length > SHOWN ? (
        <Tag label={`+${lines.length - SHOWN}`} tone="info" />
      ) : null}
    </View>
  );
}

/** Para onde vai cada linha de um ponto. */
export function BusLinesSheet({
  visible,
  place,
  transit,
  onClose,
}: {
  visible: boolean;
  place: Place;
  transit: CampusAtlas['transit'];
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      title={place.name}
      onClose={onClose}
      footer={
        <Button
          label="Como chegar a pé"
          icon="open_in_new"
          variant="outline"
          onPress={() => openWalkingRoute(place.coordinate)}
        />
      }
    >
      <View style={styles.header}>
        <Text variant="meta" tone="muted">
          {place.subtitle}
        </Text>
      </View>
      {place.busStop?.lines.map(({ code, to }) => (
        <ListRow
          key={code}
          dense
          leading={<Tag label={code} style={styles.tag} />}
          title={to.join(' · ')}
          titleWeight="regular"
          accessibilityLabel={`Linha ${code}, para ${to.join(' e ')}`}
        />
      ))}
      <Text variant="caption" tone="muted" style={styles.note}>
        {`Linhas da Prefeitura do Rio (SMTR) de ${brDate(transit.lines)}, pontos de ${brDate(transit.stops)}. Podem ter mudado: confira no ponto.`}
      </Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tag: { minWidth: 64, justifyContent: 'center' },
  header: { paddingHorizontal: 20, paddingBottom: 4 },
  note: { paddingHorizontal: 20, paddingTop: 12 },
});
