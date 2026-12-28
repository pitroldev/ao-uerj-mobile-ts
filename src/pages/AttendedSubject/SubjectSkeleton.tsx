import React from 'react';
import { View } from 'react-native';

import { Card, Skeleton, SkeletonList } from '@components/ui';

import { About, Lines, styles } from './AttendedSubject.styles';

/** O nome, a aula e as linhas, enquanto a grade não chega. */
export const SubjectSkeleton = () => (
  <View
    accessible
    accessibilityLabel="Carregando a disciplina…"
    accessibilityState={{ busy: true }}
  >
    <Skeleton width="62%" height={22} />
    <About>
      <Skeleton width="44%" />
    </About>
    <Card style={styles.first}>
      <Lines>
        <Skeleton width="38%" height={18} />
        <Skeleton width="66%" />
      </Lines>
    </Card>
    <SkeletonList count={3} style={styles.first} />
  </View>
);
