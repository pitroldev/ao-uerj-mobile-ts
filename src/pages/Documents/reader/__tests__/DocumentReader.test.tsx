import React from 'react';
import {
  act,
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import type { DocumentPdf } from '@root/modules/documents/domain/models';
import { renderWithProviders } from '@root/test-utils/render';

import { DocumentReader } from '../DocumentReader';

const mockPages = { sizes: jest.fn(), render: jest.fn() };
let mockHasModule = true;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useAppServices: () => ({ documentPages: mockHasModule ? mockPages : null }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

const PDF: DocumentPdf = {
  base64: 'JVBERi0=',
  filename: 'documento.pdf',
  mimeType: 'application/pdf',
};
const A4 = { width: 595, height: 842 };
const TITLE = 'Histórico Escolar';

const onClose = jest.fn();
const onShare = jest.fn();
async function openReader() {
  const view = await renderWithProviders(
    <DocumentReader
      open={{ title: TITLE, pdf: PDF }}
      onClose={onClose}
      onShare={onShare}
    />,
  );
  return view;
}
async function measure() {
  await fireEvent(screen.getByTestId('document-reader-area'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 700 } },
  });
}
type Callbacks = Record<string, (...args: unknown[]) => void>;
/** Os gestos do papel, na ordem em que o leitor os junta. */
function gestures() {
  const { gesture } = screen.getByTestId('mock-gesture-detector').props;
  const [pan, pinch, doubleTap] = (
    gesture.gestures as { callbacks: Callbacks }[]
  ).map(({ callbacks }) => callbacks);
  return { pan, pinch, doubleTap };
}
/** Onde o papel está. */
function paper() {
  const [transform] = screen
    .getByTestId('mock-gesture-detector')
    .queryAll(() => true)
    .map(node => StyleSheet.flatten(node.props.style as ViewStyle)?.transform)
    .filter(Array.isArray) as Record<string, number>[][];
  return Object.assign({}, ...transform) as {
    translateX: number;
    translateY: number;
    scale: number;
  };
}

beforeEach(() => {
  mockHasModule = true;
  mockPages.sizes.mockReset().mockResolvedValue([A4]);
  mockPages.render
    .mockReset()
    .mockImplementation(
      async (_pdf: DocumentPdf, page: number) => `data:page-${page}`,
    );
  onClose.mockReset();
  onShare.mockReset();
});

it('shows the page as soon as it is drawn, sharp enough to zoom in', async () => {
  await openReader();
  await measure();
  const page = await screen.findByLabelText('Página do documento');
  await waitFor(() =>
    expect(mockPages.render).toHaveBeenCalledWith(PDF, 0, expect.any(Number)),
  );
  // a página tem 358 dp de largura; a imagem, o dobro dos pixels dela
  expect(StyleSheet.flatten(page.props.style)).toMatchObject({
    left: 16,
    width: 358,
  });
  expect(mockPages.render.mock.calls[0][2]).toBeGreaterThanOrEqual(2 * 358);
  // com uma página só, nada de contador
  expect(screen.queryByText(/ de /)).toBeNull();
});

it('draws only the pages near the one in front', async () => {
  mockPages.sizes.mockResolvedValue([A4, A4, A4, A4]);
  await openReader();
  await measure();
  expect(await screen.findByText('1 de 4')).toBeOnTheScreen();
  expect(screen.getByLabelText('Página 4 de 4')).toBeOnTheScreen();
  await waitFor(() => expect(mockPages.render).toHaveBeenCalledTimes(2));
  expect(mockPages.render.mock.calls.map(call => call[1])).toEqual([0, 1]);
});

it('follows the finger, zooms with two and goes back with a double tap', async () => {
  mockPages.sizes.mockResolvedValue([A4, A4]);
  await openReader();
  await measure();
  await screen.findByText('1 de 2');
  const still = { translateX: 0, translateY: 0, scale: 1 };
  expect(paper()).toEqual(still);

  await act(() => {
    const { pan } = gestures();
    pan.onBegin({});
    pan.onStart({ translationX: 0, translationY: -6 });
    pan.onUpdate({ translationX: 40, translationY: -106, numberOfPointers: 1 });
  });
  // do tamanho da tela, o papel não anda para os lados
  expect(paper()).toEqual({ ...still, translateY: -100 });
  await act(() =>
    gestures().pan.onFinalize({ velocityX: 0, velocityY: -200 }, true),
  );
  expect(paper()).toEqual({ ...still, translateY: -200 });

  await act(() => {
    const { pinch } = gestures();
    pinch.onStart({ focalX: 195, focalY: 350 });
    pinch.onChange({ scaleChange: 2, focalX: 195, focalY: 350 });
    pinch.onFinalize();
  });
  expect(paper()).toEqual({ translateX: -195, translateY: -750, scale: 2 });

  await act(() => gestures().doubleTap.onEnd({ x: 195, y: 350 }, true));
  expect(paper()).toEqual({ ...still, translateY: -200 });
  await act(() => gestures().doubleTap.onEnd({ x: 0, y: 0 }, true));
  expect(paper().scale).toBe(2.2);
});

it.each([
  [
    'the PDF does not open',
    () => mockPages.sizes.mockRejectedValue(new Error()),
  ],
  ['it has no pages', () => mockPages.sizes.mockResolvedValue([])],
  [
    'a page cannot be drawn',
    () => mockPages.render.mockRejectedValue(new Error()),
  ],
  [
    'the app has no reader',
    () => {
      mockHasModule = false;
    },
  ],
])('offers another app when %s', async (_reason, breakIt) => {
  breakIt();
  await openReader();
  if (screen.queryByTestId('document-reader-area')) await measure();
  expect(
    await screen.findByText('Não deu para mostrar este PDF aqui.'),
  ).toBeOnTheScreen();
  await userEvent
    .setup()
    .press(screen.getByRole('button', { name: 'Abrir em outro app' }));
  expect(onShare).toHaveBeenCalledWith(PDF);
});

it('shares and closes from the bar', async () => {
  const user = userEvent.setup();
  await openReader();
  expect(screen.getByRole('header', { name: TITLE })).toBeOnTheScreen();
  await user.press(
    screen.getByRole('button', { name: 'Compartilhar documento' }),
  );
  expect(onShare).toHaveBeenCalledWith(PDF);
  await user.press(screen.getByRole('button', { name: 'Fechar documento' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
