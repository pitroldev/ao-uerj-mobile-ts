import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import type { Point } from '@root/modules/campus-map/domain/types';
import type { MapMark } from '@features/CampusMap/placeMarks';

/** O que o `onLayout` entrega no aparelho; nos testes ninguém mede sozinho. */
export const measureMap = (testID: string, width = 390, height = 700) =>
  fireEvent(
    // com a lista da busca por cima, o mapa não é lido em voz alta
    screen.getByTestId(testID, { includeHiddenElements: true }),
    'layout',
    { nativeEvent: { layout: { width, height } } },
  );

/** Onde um marcador está na tela, em dp; `undefined`, se não foi desenhado. */
export function spotOf({ name }: Pick<MapMark, 'name'>): Point | undefined {
  const button = screen.queryAllByLabelText(
    new RegExp(
      `^No mapa: ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(, com aviso)?$`,
    ),
  );
  if (button.length !== 1) return undefined;
  const { transform } = StyleSheet.flatten(button[0].parent!.props.style) as {
    transform: [{ translateX: number }, { translateY: number }];
  };
  return [transform[0].translateX, transform[1].translateY];
}

/**
 * Onde um ponto do mundo aparece na tela. A câmera não fica exposta: sai da
 * posição dos marcadores à vista.
 */
export function onScreen(marks: readonly MapMark[]) {
  const seen = marks.flatMap(mark => {
    const spot = spotOf(mark);
    return spot ? [{ at: mark.point, spot }] : [];
  });
  const [first] = seen;
  const far = seen.reduce((a, b) =>
    Math.abs(b.at[0] - first.at[0]) > Math.abs(a.at[0] - first.at[0]) ? b : a,
  );
  const perMetre = (far.spot[0] - first.spot[0]) / (far.at[0] - first.at[0]);
  return ([x, y]: Point): Point => [
    first.spot[0] + (x - first.at[0]) * perMetre,
    first.spot[1] + (y - first.at[1]) * perMetre,
  ];
}

/** O dedo no desenho, num ponto do mundo. */
export function tapMap(
  testID: string,
  marks: readonly MapMark[],
  point: Point,
) {
  const [locationX, locationY] = onScreen(marks)(point);
  return fireEvent(screen.getByTestId(`${testID}-ground`), 'press', {
    nativeEvent: { locationX, locationY },
  });
}

type Host = {
  type: string;
  props: Record<string, unknown>;
  children: (Host | string)[];
};
/** As views de um tipo num desenho: o texto do SVG não é um `Text` nativo. */
export function drawn(root: unknown, type: string): Host[] {
  const found: Host[] = [];
  const walk = (node: Host | string) => {
    if (typeof node === 'string') return;
    if (node.type === type) found.push(node);
    node.children.forEach(walk);
  };
  walk(root as Host);
  return found;
}
