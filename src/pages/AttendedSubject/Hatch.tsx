import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from 'styled-components/native';

/** Entre um risco e o outro, na horizontal. */
const STEP = 10;
/** O desenho passa da área e ela o corta: serve do dia à faixa de um tablet. */
const WIDTH = 800;
const HEIGHT = 120;
/** Riscos a 45°, num caminho só. */
const LINES = Array.from(
  { length: (WIDTH + HEIGHT) / STEP },
  (_, index) => `M${index * STEP - HEIGHT} ${HEIGHT}l${HEIGHT} ${-HEIGHT}`,
).join('');

/** Fundo riscado dos dias sem aula. Preenche quem o contém. */
export function Hatch() {
  const { colors } = useTheme();
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.surfaceMuted },
      ]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%">
        <Path d={LINES} stroke={colors.ruleStrong} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}
