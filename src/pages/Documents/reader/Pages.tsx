import React, { useMemo } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import styled, { useTheme } from 'styled-components/native';

import { Spinner, Text, useReducedMotion } from '@components/ui';
import type {
  DocumentPdf,
  PageSize,
} from '@root/modules/documents/domain/models';
import { usePdfPage } from '@root/modules/documents/presentation/usePdfPages';

import { stackPages, type PageFrame } from './paper';
import { usePaperGestures } from './usePaperGestures';

const MARGIN = 16;
const TOP = 24;
const BETWEEN = 12;
/** Num tablet, ou com o celular deitado, a página não estica. */
const WIDEST = 640;
/** Desenhada com o dobro da tela, a letra continua nítida de perto. */
const SHARPNESS = 2;
const MOST_PIXELS = 2200;
const FADE_MS = 150;

const Paper = styled.View`
  position: absolute;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme }) => theme.reader.paper};
`;

const Counter = styled.View<{ $bottom: number }>`
  position: absolute;
  bottom: ${({ $bottom }) => $bottom}px;
  align-self: center;
  padding: ${({ theme }) => `${theme.spacing.xs}px ${theme.spacing.md}px`};
  border-radius: ${({ theme }) => theme.radii.pill}px;
  background-color: ${({ theme }) => theme.colors.snackbar};
`;

type Props = {
  pdf: DocumentPdf;
  sizes: readonly PageSize[];
  /** A área de leitura, em dp. */
  width: number;
  height: number;
  /** A área segura de baixo. */
  inset: number;
  onFail: () => void;
};

/** As páginas do PDF, que o aluno arrasta e aproxima com os dedos. */
export function Pages({ pdf, sizes, width, height, inset, onFail }: Props) {
  const theme = useTheme();
  const still = useReducedMotion();
  const pageWidth = Math.min(width - 2 * MARGIN, WIDEST);
  const { frames, stage } = useMemo(() => {
    const stack = stackPages(sizes, pageWidth, {
      top: TOP,
      between: BETWEEN,
      bottom: TOP + inset,
    });
    return {
      frames: stack.frames,
      stage: { width, height, content: stack.content },
    };
  }, [height, inset, pageWidth, sizes, width]);
  const { gesture, style, page } = usePaperGestures(stage, frames, still);

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          style={[StyleSheet.absoluteFill, styles.clip]}
          collapsable={false}
        >
          <Animated.View style={[{ width, height: stage.content }, style]}>
            {frames.map((frame, index) => (
              <Page
                key={index}
                pdf={pdf}
                index={index}
                count={frames.length}
                frame={frame}
                left={(width - pageWidth) / 2}
                width={pageWidth}
                // cada página é uma imagem grande: só a da frente e as vizinhas
                near={Math.abs(index - page) <= 1}
                fade={still ? 0 : FADE_MS}
                onFail={onFail}
              />
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
      {frames.length > 1 ? (
        <Counter $bottom={inset + theme.spacing.lg} pointerEvents="none">
          <Text variant="meta" weight="medium" color={theme.colors.onSnackbar}>
            {`${page + 1} de ${frames.length}`}
          </Text>
        </Counter>
      ) : null}
    </>
  );
}

type PageProps = Pick<Props, 'pdf' | 'onFail' | 'width'> & {
  index: number;
  count: number;
  frame: PageFrame;
  left: number;
  near: boolean;
  fade: number;
};

function Page({
  index,
  count,
  frame,
  left,
  width,
  near,
  ...picture
}: PageProps) {
  return (
    <Paper
      style={{ top: frame.top, left, width, height: frame.height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        count > 1 ? `Página ${index + 1} de ${count}` : 'Página do documento'
      }
    >
      {near ? <Picture index={index} width={width} {...picture} /> : null}
    </Paper>
  );
}

function Picture({
  pdf,
  index,
  width,
  fade,
  onFail,
}: Pick<PageProps, 'pdf' | 'index' | 'width' | 'fade' | 'onFail'>) {
  const theme = useTheme();
  const pixels = Math.min(
    PixelRatio.getPixelSizeForLayoutSize(width) * SHARPNESS,
    MOST_PIXELS,
  );
  const uri = usePdfPage(pdf, index, pixels, onFail);
  if (!uri) return <Spinner color={theme.reader.onPaper} />;
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      resizeMode="stretch"
      fadeDuration={fade}
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
