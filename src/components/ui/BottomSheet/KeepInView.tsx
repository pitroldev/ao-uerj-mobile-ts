import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { offsetToShow } from './offsetToShow';

type Piece = React.ComponentRef<typeof View>;

export const KeepInViewContext = createContext<(piece: Piece | null) => void>(
  () => undefined,
);

/**
 * O pedaço da folha em uso: um campo e o que aparece embaixo dele. A folha
 * rola até ele caber na tela, também quando o teclado a encolhe.
 */
export function KeepInView({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<Piece>(null);
  const keep = useContext(KeepInViewContext);
  useLayoutEffect(() => {
    if (!active) return undefined;
    keep(ref.current);
    return () => keep(null);
  }, [active, keep]);
  return (
    <View ref={ref} onLayout={active ? () => keep(ref.current) : undefined}>
      {children}
    </View>
  );
}

/**
 * A rolagem da folha, que segue o `KeepInView` em uso. `covered` é quanto da
 * parte de baixo fica sob o teclado ou a barra do sistema.
 */
export function useKeepInView(smooth: boolean, covered: number) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<Piece>(null);
  const current = useRef<Piece | null>(null);
  const area = useRef({ y: 0, height: 0 });

  const follow = useCallback((animated: boolean) => {
    if (!contentRef.current) return;
    current.current?.measureLayout(
      contentRef.current,
      (_x, top, _width, height) => {
        const y = offsetToShow({ top, height }, area.current);
        if (y !== null) scrollRef.current?.scrollTo({ y, animated });
      },
    );
  }, []);
  const keep = useCallback(
    (piece: Piece | null) => {
      current.current = piece;
      follow(smooth);
    },
    [follow, smooth],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      area.current.y = event.nativeEvent.contentOffset.y;
    },
    [],
  );
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent.layout.height - covered;
      const shrank = height < area.current.height;
      area.current.height = height;
      // o teclado encolhe a folha quadro a quadro: a rolagem vai junto. Ao
      // crescer, nada se escondeu, e a folha fica onde o aluno a deixou
      if (shrank) follow(false);
    },
    [follow, covered],
  );
  return { scrollRef, contentRef, keep, onScroll, onLayout };
}
