import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'styled-components/native';
import { useReducedMotion } from '@components/ui';
import {
  frameCamera,
  type Camera,
} from '@root/modules/campus-map/domain/geometry';
import type { Bounds, Point } from '@root/modules/campus-map/domain/types';
import type { MapMark, StreetLabel } from '@features/CampusMap/placeMarks';
import { MapControls } from './MapControls';
import { MapLayer } from './MapLayer';
import { MapMarks } from './MapMarks';
import { MAP_BUFFER_DP, sameCamera, type MapAim } from './mapMotion';
import { useMapCamera } from './useMapCamera';
import { usePlotSize } from './usePlotSize';

type Props = {
  testID: string;
  accessibilityLabel: string;
  /** Para onde fica o norte, em graus a partir do alto da tela. */
  north: number;
  /** De quem são os dados; o toque abre as fontes. */
  credit: string;
  onCredit: () => void;
  aim: MapAim;
  /** Os pontos do campus inteiro: o zoom mais longe e o desenho de reserva. */
  whole: readonly Point[];
  /** Até onde se arrasta e até onde há desenho, em metros. */
  within: Bounds;
  extent?: Bounds;
  /** O zoom mais perto, em metros por dp: por padrão, uma sala de 6 m com 60. */
  nearest?: number;
  /** O desenho, em metros, e o que ele mostra: outra chave, outro desenho. */
  scene: React.ReactNode;
  sceneKey: string;
  marks: readonly MapMark[];
  streets: readonly StreetLabel[];
  onMark: (id: string) => void;
  /** O toque no desenho, fora dos marcadores, em metros. */
  onPoint: (point: Point) => void;
  /** Em cima do mapa: a busca, o cartão embaixo e a coluna à direita. */
  top?: React.ReactNode;
  card?: React.ReactNode;
  side?: React.ReactNode;
  /** A coluna é alta: o enquadramento desvia dela. */
  tallSide?: boolean;
  /** A lista que cobre o mapa enquanto se busca. */
  results?: React.ReactNode;
};

/** Os botões do canto e a folga em volta deles. */
const CONTROLS_HEIGHT = 64;
const SIDE_WIDTH = 64;
/** O botão que fica no lugar da coluna, em cima do zoom. */
const SIDE_BUTTON_HEIGHT = 52;
/** O desenho de reserva espera o principal ficar pronto. */
const RESERVE_MS = 900;

/**
 * O mapa de ponta a ponta, com a busca e o cartão por cima. Ele só existe
 * depois de a área e o que a cobre terem medida: o enquadramento é o da parte
 * livre, e o desenho é feito uma vez.
 */
export function MapStage(props: Props) {
  const { top, card, side, tallSide, results } = props;
  const theme = useTheme();
  const safeArea = useSafeAreaInsets();
  const [plotRef, plot, onPlotLayout] = usePlotSize();
  const [topRef, topSize, onTopLayout] = usePlotSize();
  const [cardRef, cardSize, onCardLayout] = usePlotSize();
  const covered = Boolean(results);
  const topHeight = top ? (topSize?.height ?? 0) : 0;
  return (
    <View style={styles.fill}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.campusMap.ground },
        ]}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        <GestureHandlerRootView
          style={styles.fill}
          testID={props.testID}
          onLayout={onPlotLayout}
        >
          <View
            ref={plotRef}
            style={[StyleSheet.absoluteFill, styles.clip]}
            collapsable={false}
          >
            {plot ? (
              <Viewport
                {...props}
                width={plot.width}
                height={plot.height}
                covers={{
                  top: topHeight,
                  bottom: cardSize?.height ?? 0,
                  right: tallSide ? SIDE_WIDTH : 0,
                  corner: side && !tallSide ? SIDE_BUTTON_HEIGHT : 0,
                }}
              />
            ) : null}
          </View>
        </GestureHandlerRootView>
      </View>
      <View
        ref={cardRef}
        onLayout={onCardLayout}
        collapsable={false}
        pointerEvents="box-none"
        // sem cartão ainda sobra a área segura, e a medida vale dos dois jeitos
        style={[styles.card, { minHeight: Math.max(1, safeArea.bottom) }]}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        {card}
      </View>
      {results ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              paddingTop: topHeight,
              backgroundColor: theme.colors.background,
            },
          ]}
        >
          {results}
        </View>
      ) : null}
      {top ? (
        <View
          ref={topRef}
          onLayout={onTopLayout}
          collapsable={false}
          pointerEvents="box-none"
          style={styles.top}
        >
          {top}
        </View>
      ) : null}
    </View>
  );
}

type ViewportProps = Props & {
  width: number;
  height: number;
  /** O que está por cima do mapa, em dp; `corner`, em cima do zoom. */
  covers: { top: number; bottom: number; right: number; corner: number };
};

function Viewport({
  testID,
  accessibilityLabel,
  north,
  credit,
  onCredit,
  aim,
  whole,
  within,
  extent,
  nearest = 0.1,
  scene,
  sceneKey,
  marks,
  streets,
  onMark,
  onPoint,
  side,
  width,
  height,
  covers: { top, bottom, right, corner },
}: ViewportProps) {
  const still = useReducedMotion();
  const insets = useMemo(
    () => ({
      top,
      right,
      bottom: bottom + CONTROLS_HEIGHT + corner,
      left: 0,
    }),
    [top, right, bottom, corner],
  );
  const { points, closest, farthest, padding } = aim;
  const size = useMemo(() => ({ width, height }), [width, height]);
  const overview = useMemo(
    () => frameCamera(whole, size, { insets, padding: 16 }),
    [whole, size, insets],
  );
  const frame = useMemo(
    () =>
      points === whole
        ? overview
        : frameCamera(points, size, { insets, closest, farthest, padding }),
    [points, whole, overview, size, insets, closest, farthest, padding],
  );
  const { view, live, gesture, zoomBy, recentre } = useMapCamera({
    request: { focusKey: aim.key, sceneKey, frame, reveal: aim.reveal },
    width,
    height,
    insets,
    minWidth: nearest * width,
    // um pouco além do campus inteiro
    maxWidth: overview.width * 1.15,
    centreWithin: within,
    extent,
    still,
  });
  const { rasters, settled } = view;
  const now = rasters[rasters.length - 1];
  const unit = now.camera.width / width;
  const margin = MAP_BUFFER_DP * unit;
  const region = useMemo<Bounds>(
    () => [
      now.camera.x - margin,
      now.camera.y - margin,
      now.camera.x + now.camera.width + margin,
      now.camera.y + now.camera.height + margin,
    ],
    [now.camera, margin],
  );
  // o campus inteiro em baixa resolução, por baixo: um arraste rápido ou uma
  // pinça larga nunca mostram o vazio
  const [reserve, setReserve] = useState<{ key: string; overview: Camera }>();
  useEffect(() => {
    const timer = setTimeout(
      () => setReserve({ key: sceneKey, overview }),
      RESERVE_MS,
    );
    return () => clearTimeout(timer);
  }, [sceneKey, overview]);

  function pressMap({ nativeEvent }: GestureResponderEvent) {
    const camera = live.get();
    const metres = camera.width / width;
    onPoint([
      camera.x + nativeEvent.locationX * metres,
      camera.y + nativeEvent.locationY * metres,
    ]);
  }

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          {reserve ? (
            <MapLayer
              key={`reserve-${reserve.key}`}
              frozen
              raster={{
                id: -1,
                camera: reserve.overview,
                sceneKey: reserve.key,
                entrance: 'instant',
              }}
              live={live}
              width={width}
              height={height}
              density={0.5}
              still
            >
              {scene}
            </MapLayer>
          ) : null}
          {rasters.map(raster => (
            <MapLayer
              key={raster.id}
              frozen={raster !== now}
              raster={raster}
              live={live}
              width={width}
              height={height}
              still={still}
              accessibilityLabel={accessibilityLabel}
            >
              {scene}
            </MapLayer>
          ))}
          <Pressable
            testID={`${testID}-ground`}
            accessible={false}
            importantForAccessibility="no"
            onPress={pressMap}
            style={StyleSheet.absoluteFill}
          />
          <MapMarks
            marks={marks}
            streets={streets}
            unit={unit}
            region={region}
            live={live}
            width={width}
            onPress={onMark}
          />
        </View>
      </GestureDetector>
      <MapControls
        bottom={bottom}
        north={north}
        unit={settled.width / width}
        credit={credit}
        onCredit={onCredit}
        onZoom={zoomBy}
        onRecentre={sameCamera(settled, frame) ? undefined : recentre}
      />
      {side ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.side,
            { top: top + 8, bottom: bottom + CONTROLS_HEIGHT },
          ]}
        >
          {side}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  card: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  side: {
    position: 'absolute',
    right: 12,
    justifyContent: 'flex-end',
  },
});
