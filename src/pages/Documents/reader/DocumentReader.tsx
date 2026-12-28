import React, { useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  StyleSheet,
  type LayoutChangeEvent,
  type ModalProps,
  type TextInstance,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styled, { useTheme } from 'styled-components/native';

import {
  Button,
  Icon,
  IconButton,
  SnackbarHost,
  Text,
  useReducedMotion,
} from '@components/ui';
import type { DocumentPdf } from '@root/modules/documents/domain/models';
import { usePdfPages } from '@root/modules/documents/presentation/usePdfPages';

import { Pages } from './Pages';

const ORIENTATIONS: ModalProps['supportedOrientations'] = [
  'portrait',
  'landscape',
];

const Root = styled.View`
  flex: 1;
  background-color: ${({ theme }) => theme.reader.table};
`;

const Bar = styled.View<{ $top: number }>`
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
  min-height: ${({ $top }) => 56 + $top}px;
  padding: ${({ $top }) => $top}px 4px 0px 4px;
`;

const Title = styled(Text)`
  flex: 1;
`;

const Unreadable = styled.View`
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.lg}px;
  padding: ${({ theme }) => theme.layout.gutter}px;
`;

type Props = {
  /** O PDF aberto; `null` com o leitor fechado. */
  open: { title: string; pdf: DocumentPdf } | null;
  onClose: () => void;
  onShare: (pdf: DocumentPdf) => void;
};

/** O PDF em tela cheia, dentro do app: ler, aproximar e compartilhar. */
export function DocumentReader({ open, onClose, onShare }: Props) {
  const reduced = useReducedMotion();
  const titleRef = useRef<TextInstance>(null);
  const focusTitle = () => {
    if (titleRef.current)
      AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
  };
  return (
    <Modal
      visible={open !== null}
      animationType={reduced ? 'none' : 'fade'}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={ORIENTATIONS}
      onRequestClose={onClose}
      onShow={focusTitle}
    >
      {open ? (
        <Reader
          titleRef={titleRef}
          title={open.title}
          pdf={open.pdf}
          onClose={onClose}
          onShare={() => onShare(open.pdf)}
        />
      ) : null}
    </Modal>
  );
}

function Reader({
  titleRef,
  title,
  pdf,
  onClose,
  onShare,
}: {
  titleRef: React.RefObject<TextInstance | null>;
  title: string;
  pdf: DocumentPdf;
  onClose: () => void;
  onShare: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { sizes, failed, onFail } = usePdfPages(pdf);
  const [area, setArea] = useState<{ width: number; height: number }>();
  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setArea({ width, height });
  };
  return (
    <Root accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Bar $top={insets.top}>
        <IconButton
          icon="close"
          onBrand
          accessibilityLabel="Fechar documento"
          onPress={onClose}
        />
        <Title
          ref={titleRef}
          variant="body"
          weight="semibold"
          tone="onBrand"
          numberOfLines={2}
          accessibilityRole="header"
        >
          {title}
        </Title>
        <IconButton
          icon="share"
          onBrand
          accessibilityLabel="Compartilhar documento"
          onPress={onShare}
        />
      </Bar>
      {failed ? (
        <Unreadable>
          <Icon
            name="description"
            size={40}
            color={theme.colors.onBrandMuted}
          />
          <Text variant="body" tone="onBrand" align="center">
            Não deu para mostrar este PDF aqui.
          </Text>
          <Button label="Abrir em outro app" onPress={onShare} />
        </Unreadable>
      ) : (
        <GestureHandlerRootView
          style={styles.area}
          testID="document-reader-area"
          onLayout={measure}
        >
          {area && sizes ? (
            <Pages
              pdf={pdf}
              sizes={sizes}
              width={area.width}
              height={area.height}
              inset={insets.bottom}
              onFail={onFail}
            />
          ) : null}
        </GestureHandlerRootView>
      )}
      {/* avisos por cima do leitor, que é uma janela acima do app */}
      <SnackbarHost />
    </Root>
  );
}

const styles = StyleSheet.create({ area: { flex: 1 } });
