import React, { useEffect, useLayoutEffect } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G } from 'react-native-svg';
import type { Bounds } from '@root/modules/campus-map/domain/types';
import { MapRegion, MapUnit } from '@features/CampusMap/mapRaster';
import { layerTransform, MAP_BUFFER_DP, type Raster } from './mapMotion';
import { FLIGHT_MS, type LiveCamera } from './useMapCamera';

/** A troca de um andar pelo outro, no mesmo lugar. */
const SWAP_MS = 220;

type Props = {
  raster: Raster;
  live: LiveCamera;
  width: number;
  height: number;
  /** Pixels por dp do desenho: metade, para o de reserva. */
  density?: number;
  /** Fica como está, mesmo que a cena mude: já tem outro por cima. */
  frozen?: boolean;
  /** Sem animação, para quem pede menos movimento. */
  still: boolean;
  /** O de reserva não é lido em voz alta nem tem textos. */
  accessibilityLabel?: string;
  /** O desenho, em metros. */
  children: React.ReactNode;
};

/**
 * Um desenho parado, com margem em volta, que a GPU move atrás da câmera. A
 * câmera dele é a transformação do grupo: outro recorte não muda nada no
 * desenho além dela.
 */
export const MapLayer = React.memo(
  function MapLayer({
    raster,
    live,
    width,
    height,
    density = 1,
    still,
    accessibilityLabel,
    children,
  }: Props) {
    const { camera, entrance } = raster;
    const base = useSharedValue(camera);
    const shown = useSharedValue(entrance === 'instant' || still ? 1 : 0);
    useLayoutEffect(() => {
      base.set(camera);
    }, [base, camera]);
    useEffect(() => {
      shown.set(
        entrance === 'arrive'
          ? withDelay(
              FLIGHT_MS * 0.4,
              withTiming(1, { duration: FLIGHT_MS * 0.5 }),
            )
          : withTiming(1, { duration: SWAP_MS }),
      );
    }, [entrance, shown]);
    const style = useAnimatedStyle<ViewStyle>(() => ({
      opacity: shown.get(),
      transformOrigin: '0% 0%',
      transform: layerTransform(base.get(), live.get(), width, density),
    }));

    const unit = camera.width / width;
    const margin = MAP_BUFFER_DP * unit;
    const scale = density / unit;
    const region: Bounds | null = accessibilityLabel
      ? [
          camera.x - margin,
          camera.y - margin,
          camera.x + camera.width + margin,
          camera.y + camera.height + margin,
        ]
      : null;
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.layer,
          {
            width: (width + 2 * MAP_BUFFER_DP) * density,
            height: (height + 2 * MAP_BUFFER_DP) * density,
          },
          style,
        ]}
      >
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          accessibilityLabel={accessibilityLabel}
        >
          <G
            transform={`matrix(${scale} 0 0 ${scale} ${(margin - camera.x) * scale} ${(margin - camera.y) * scale})`}
          >
            <MapUnit.Provider value={unit}>
              <MapRegion.Provider value={region}>{children}</MapRegion.Provider>
            </MapUnit.Provider>
          </G>
        </Svg>
      </Animated.View>
    );
  },
  (before, after) =>
    after.frozen ||
    (Object.keys(after) as (keyof Props)[]).every(
      key => before[key] === after[key],
    ),
);

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
});
