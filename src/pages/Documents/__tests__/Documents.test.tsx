import React from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  act,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import { snackbar } from '@components/ui';
import { PortalMonitor } from '@root/modules/connectivity/application/PortalMonitor';
import { PortalStatusProvider } from '@root/modules/connectivity/presentation/PortalStatusContext';
import type { SavedDocumentsPort } from '@root/modules/documents/application/ports';
import { MAX_SAVED_DOCUMENTS } from '@root/modules/documents/domain/documents';
import type {
  DocumentPdf,
  SavedDocument,
  StudentDocument,
} from '@root/modules/documents/domain/models';
import { AppError } from '@root/shared/errors/AppError';
import {
  createTestQueryClient,
  renderWithProviders,
} from '@root/test-utils/render';

import { DocumentsPage } from '../Documents';

const mockDocuments = {
  list: jest.fn(),
  issue: jest.fn(),
  remove: jest.fn(),
  renew: jest.fn(),
};
const mockSharing = { share: jest.fn() };
/** PDFs guardados no aparelho (o cofre); `null` sem o módulo nativo. */
let mockSaved: SavedDocumentsPort | null = null;
let mockFocused = true;
let mockScope = 'a';
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => mockFocused,
}));
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => ({
    status: 'signedIn',
    account: { scope: mockScope, period: '2026.2', name: 'Marina' },
  }),
  useAppServices: () => ({
    documents: mockDocuments,
    documentSharing: mockSharing,
    savedDocuments: mockSaved,
    documentPages: null,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockNow = new Date(2026, 11, 28, 14, 5);
jest.mock('@features/AttendedClassesSchedule/useNow', () => ({
  useNow: () => mockNow,
}));
const mockMoment = jest.fn();
jest.mock('@root/modules/delivery/presentation/DeliveryProvider', () => ({
  usePositiveMoment: () => mockMoment,
}));

const REGULAR: StudentDocument = {
  id: '10:1:900',
  title: 'Declaração de Matrícula',
  validUntil: '27/01/2027',
  hasExistingDocument: true,
  canIssue: true,
  canDelete: true,
  revision: 'revision-1',
};
const HISTORY: StudentDocument = {
  id: '20:1:0',
  title: 'Histórico Escolar',
  validUntil: null,
  hasExistingDocument: false,
  canIssue: true,
  canDelete: false,
  revision: null,
};
const HISTORY_ISSUED: StudentDocument = {
  ...HISTORY,
  id: '20:1:77',
  validUntil: '11/02/2027',
  hasExistingDocument: true,
  canDelete: true,
  revision: 'revision-1',
};
function pdf(base64: string): DocumentPdf {
  return { base64, filename: 'documento.pdf', mimeType: 'application/pdf' };
}
const PDF = pdf('JVBERi0=');
const TODAY = pdf('bm92bw==');
function copyOf(
  document: StudentDocument,
  rest: Partial<SavedDocument> = {},
): SavedDocument {
  const { id, title, validUntil } = document;
  const savedAt = new Date(2026, 11, 10, 9).getTime();
  return { id, title, validUntil, savedAt, pdf: PDF, ...rest };
}
function vault(...first: SavedDocument[]): SavedDocumentsPort {
  let items = first;
  return {
    list: async () => items,
    save: async (_scope, document) => {
      items = [document, ...items.filter(({ id }) => id !== document.id)].slice(
        0,
        MAX_SAVED_DOCUMENTS,
      );
    },
    remove: async (_scope, id) => {
      items = items.filter(item => item.id !== id);
    },
    clear: async () => {
      items = [];
    },
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}
function mount(theme: 'light' | 'dark' = 'light') {
  return renderWithProviders(<DocumentsPage />, {
    theme,
    queryClient: createTestQueryClient(),
  });
}
/** A linha de um documento: "Título. O que está escrito embaixo". */
const row = (document: Pick<StudentDocument, 'title'>, text: string) =>
  screen.getByRole('button', { name: `${document.title}. ${text}` });
const findRow = (document: Pick<StudentDocument, 'title'>, text: string) =>
  screen.findByRole('button', { name: `${document.title}. ${text}` });
const dots = (document: Pick<StudentDocument, 'title'>) =>
  screen.getByRole('button', { name: `Opções: ${document.title}` });
/** Sem o módulo nativo no Jest, o leitor oferece outro app. */
const readerIsOpen = () =>
  screen.queryByRole('button', { name: 'Compartilhar documento' }) !== null;

let user: ReturnType<typeof userEvent.setup>;
let warnings: jest.SpyInstance;
beforeEach(() => {
  user = userEvent.setup();
  mockFocused = true;
  mockScope = 'a';
  mockSaved = vault();
  mockMoment.mockReset();
  onlineManager.setOnline(true);
  mockDocuments.list.mockReset().mockResolvedValue([REGULAR, HISTORY]);
  mockDocuments.issue.mockReset().mockResolvedValue(PDF);
  mockDocuments.remove.mockReset().mockResolvedValue(undefined);
  mockDocuments.renew.mockReset().mockResolvedValue(TODAY);
  mockSharing.share.mockReset().mockResolvedValue(undefined);
  warnings = jest.spyOn(snackbar, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

it.each(['light', 'dark'] as const)(
  'lists each document with how it is, in %s',
  async theme => {
    await mount(theme);
    expect(await findRow(REGULAR, 'Válido até 27/01/2027')).toBeEnabled();
    expect(row(HISTORY, 'Toque para emitir')).toBeEnabled();
    expect(dots(REGULAR)).toBeOnTheScreen();
    // o que não foi emitido só tem o que fazer com um toque
    expect(
      screen.queryByRole('button', { name: `Opções: ${HISTORY.title}` }),
    ).toBeNull();
  },
);

it('shows a skeleton, an empty catalogue and an unavailable type', async () => {
  mockDocuments.list.mockReturnValue(new Promise(() => undefined));
  const first = await mount();
  expect(screen.getByLabelText('Carregando documentos…')).toBeBusy();
  await first.unmount();
  mockDocuments.list.mockResolvedValue([]);
  const second = await mount();
  expect(
    await screen.findByText('Nenhum documento disponível'),
  ).toBeOnTheScreen();
  await second.unmount();
  mockDocuments.list.mockResolvedValue([{ ...HISTORY, canIssue: false }]);
  await mount();
  expect(await findRow(HISTORY, 'Indisponível no momento')).toBeDisabled();
});

it('retries a failed catalogue load', async () => {
  mockDocuments.list.mockRejectedValueOnce(
    new AppError('PORTAL_LAYOUT_CHANGED'),
  );
  await mount();
  expect(
    await screen.findByText('Não foi possível consultar os documentos'),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText(REGULAR.title)).toBeOnTheScreen();
  expect(mockDocuments.list).toHaveBeenCalledTimes(2);
});

it('one tap issues the document and opens it, and the list shows it is from today', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  await mount();
  await user.press(await findRow(HISTORY, 'Toque para emitir'));
  expect(row(HISTORY, 'Emitindo…')).toBeBusy();
  // só o que precisa do portal espera
  expect(row(REGULAR, 'Válido até 27/01/2027')).toBeDisabled();

  mockDocuments.list.mockResolvedValue([REGULAR, HISTORY_ISSUED]);
  await act(() => request.resolve(PDF));
  expect(mockDocuments.issue).toHaveBeenCalledWith(HISTORY.id, {
    signal: expect.any(AbortSignal),
  });
  await waitFor(() => expect(readerIsOpen()).toBe(true));
  expect(mockMoment).not.toHaveBeenCalled();
  await user.press(screen.getByRole('button', { name: 'Fechar documento' }));
  expect(readerIsOpen()).toBe(false);
  expect(
    await findRow(HISTORY_ISSUED, 'Emitido hoje · válido até 11/02/2027'),
  ).toBeEnabled();
  // o PDF emitido é um momento bom, mas não por cima dele
  await waitFor(() => expect(mockMoment).toHaveBeenCalledTimes(1));

  // de novo, sem pedir outro ao portal
  await user.press(row(HISTORY_ISSUED, 'Emitido hoje · válido até 11/02/2027'));
  expect(readerIsOpen()).toBe(true);
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);
});

it('says why a document did not open', async () => {
  mockDocuments.issue.mockRejectedValue(new AppError('NETWORK'));
  await mount();
  await user.press(await findRow(REGULAR, 'Válido até 27/01/2027'));
  await waitFor(() =>
    expect(warnings).toHaveBeenCalledWith(
      'Não foi possível abrir o documento.',
      'Verifique sua conexão e tente novamente.',
    ),
  );
  expect(readerIsOpen()).toBe(false);
  await user.press(await findRow(HISTORY, 'Toque para emitir'));
  await waitFor(() =>
    expect(warnings).toHaveBeenLastCalledWith(
      'Não foi possível emitir o documento.',
      expect.any(String),
    ),
  );
});

it('shares from the reader and from the options, without asking the portal twice', async () => {
  await mount();
  await user.press(await findRow(REGULAR, 'Válido até 27/01/2027'));
  await user.press(
    await screen.findByRole('button', { name: 'Compartilhar documento' }),
  );
  expect(mockSharing.share).toHaveBeenCalledWith(PDF);
  await user.press(screen.getByRole('button', { name: 'Fechar documento' }));

  mockSharing.share.mockRejectedValueOnce(new AppError('SERVICE_UNAVAILABLE'));
  await user.press(dots(REGULAR));
  await user.press(screen.getByRole('button', { name: 'Compartilhar' }));
  await waitFor(() =>
    expect(warnings).toHaveBeenCalledWith(
      'Não foi possível compartilhar.',
      'O serviço está indisponível. Tente novamente mais tarde.',
    ),
  );
  expect(mockSharing.share).toHaveBeenCalledTimes(2);
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);
});

it('keeps a document on the device with a switch, and opens it without internet', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  await user.press(dots(REGULAR));
  const keep = () =>
    screen.getByRole('switch', { name: /Guardar no aparelho/ });
  expect(keep()).not.toBeChecked();
  await user.press(keep());
  // liga na hora, e diz que ainda está guardando
  expect(keep()).toBeChecked();
  expect(keep()).toBeBusy();
  expect(within(keep()).getByText('Guardando…')).toBeOnTheScreen();
  await act(() => request.resolve(PDF));
  await waitFor(() => expect(keep()).not.toBeBusy());
  expect(keep()).toBeChecked();
  // o nome é explícito: no Android, "ocupado" ficaria no lugar dele
  expect(keep()).toHaveProp(
    'accessibilityLabel',
    'Guardar no aparelho, Abre sem internet',
  );
  await user.press(screen.getByRole('button', { name: 'Fechar' }));

  await act(() => onlineManager.setOnline(false));
  await user.press(
    await findRow(REGULAR, 'Válido até 27/01/2027 · no aparelho'),
  );
  expect(readerIsOpen()).toBe(true);
  await user.press(screen.getByRole('button', { name: 'Fechar documento' }));
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);

  await user.press(dots(REGULAR));
  await user.press(keep());
  await waitFor(() => expect(keep()).not.toBeChecked());
});

it('tells which document left the device to make room', async () => {
  const info = jest.spyOn(snackbar, 'info').mockImplementation(() => undefined);
  const others = Array.from({ length: MAX_SAVED_DOCUMENTS }, (_, index) =>
    copyOf(HISTORY, { id: `30:${index}:1`, title: `Antigo ${index + 1}` }),
  );
  mockSaved = vault(...others);
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  await user.press(dots(REGULAR));
  await user.press(screen.getByRole('switch', { name: /Guardar no aparelho/ }));
  await waitFor(() =>
    expect(info).toHaveBeenCalledWith(
      'Antigo 5 saiu do aparelho.',
      'Cabem 5 documentos guardados.',
    ),
  );
});

it('offers to keep PDFs only where the device can encrypt them', async () => {
  mockSaved = null;
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  await user.press(dots(REGULAR));
  expect(
    screen.getByRole('button', { name: 'Compartilhar' }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('switch')).toBeNull();
});

it('swaps the document for one from today, on the portal and on the device', async () => {
  mockSaved = vault(copyOf(REGULAR));
  const announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
  const request = deferred<DocumentPdf>();
  mockDocuments.renew.mockReturnValue(request.promise);
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027 · no aparelho');
  await user.press(dots(REGULAR));
  expect(screen.getByText('Exclui este e emite outro hoje')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: /^Atualizar/ }));
  expect(await findRow(REGULAR, 'Trocando pelo de hoje…')).toBeBusy();

  const renewed = {
    ...REGULAR,
    id: '10:1:901',
    validUntil: '28/02/2027',
    revision: 'revision-2',
  };
  mockDocuments.list.mockResolvedValue([renewed, HISTORY]);
  await act(() => request.resolve(TODAY));
  expect(await findRow(renewed, 'Emitido hoje · no aparelho')).toBeEnabled();
  expect(announce).toHaveBeenCalledWith('Documento atualizado');
  expect(mockDocuments.renew).toHaveBeenCalledWith(
    { id: REGULAR.id, revision: REGULAR.revision },
    { signal: expect.any(AbortSignal) },
  );
  // a cópia do aparelho também é a nova, e a antiga saiu
  expect(await mockSaved.list('a')).toEqual([
    expect.objectContaining({ id: '10:1:901', pdf: TODAY }),
  ]);
  expect(screen.queryByText('Guardados no aparelho')).toBeNull();
});

it('keeps the old copy at hand when the new document does not come', async () => {
  mockSaved = vault(copyOf(REGULAR));
  mockDocuments.renew.mockRejectedValue(new AppError('DOCUMENT_NOT_REISSUED'));
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027 · no aparelho');
  mockDocuments.list.mockResolvedValue([
    { ...HISTORY, id: '10:1:0', title: REGULAR.title },
    HISTORY,
  ]);
  await user.press(dots(REGULAR));
  await user.press(screen.getByRole('button', { name: /^Atualizar/ }));
  await waitFor(() =>
    expect(warnings).toHaveBeenCalledWith(
      'Não foi possível atualizar o documento.',
      'O documento antigo foi excluído, mas o novo não chegou. Toque nele para tentar de novo.',
    ),
  );
  expect(await findRow(REGULAR, 'Toque para emitir')).toBeEnabled();
  expect(screen.getByText('Guardados no aparelho')).toBeOnTheScreen();
  expect(
    row(REGULAR, 'Guardado em 10/12/2026 · válido até 27/01/2027'),
  ).toBeEnabled();
});

it('asks before deleting, and takes the copy of the device with it', async () => {
  mockSaved = vault(copyOf(REGULAR));
  const success = jest
    .spyOn(snackbar, 'success')
    .mockImplementation(() => undefined);
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027 · no aparelho');
  const ask = async () => {
    await user.press(dots(REGULAR));
    await user.press(screen.getByRole('button', { name: 'Excluir' }));
    expect(
      await screen.findByRole('header', { name: 'Excluir documento?' }),
    ).toBeOnTheScreen();
  };
  await ask();
  expect(
    screen.getByText(
      'Sai do Aluno Online e do aparelho, e não dá para desfazer.',
    ),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Cancelar' }));
  await waitFor(() =>
    expect(
      screen.queryByRole('header', { name: 'Excluir documento?' }),
    ).toBeNull(),
  );
  expect(mockDocuments.remove).not.toHaveBeenCalled();

  await ask();
  mockDocuments.list.mockResolvedValue([
    { ...HISTORY, id: '10:1:0', title: REGULAR.title },
    HISTORY,
  ]);
  await user.press(screen.getByRole('button', { name: 'Excluir' }));
  await waitFor(() =>
    expect(success).toHaveBeenCalledWith('Documento excluído.'),
  );
  expect(mockDocuments.remove).toHaveBeenCalledWith(
    { id: REGULAR.id, revision: REGULAR.revision },
    { signal: expect.any(AbortSignal) },
  );
  expect(await findRow(REGULAR, 'Toque para emitir')).toBeEnabled();
  expect(await mockSaved.list('a')).toEqual([]);
});

it('keeps the confirmation open when deletion fails', async () => {
  mockDocuments.remove.mockRejectedValue(new AppError('NETWORK'));
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  await user.press(dots(REGULAR));
  await user.press(screen.getByRole('button', { name: 'Excluir' }));
  await screen.findByRole('header', { name: 'Excluir documento?' });
  await user.press(screen.getByRole('button', { name: 'Excluir' }));
  await waitFor(() =>
    expect(warnings).toHaveBeenCalledWith(
      'Não foi possível excluir o documento.',
      'Verifique sua conexão e tente novamente.',
    ),
  );
  expect(
    screen.getByRole('header', { name: 'Excluir documento?' }),
  ).toBeOnTheScreen();
  expect(mockDocuments.remove).toHaveBeenCalledTimes(1);
});

it('without internet, opens what is on the device and holds the rest', async () => {
  mockSaved = vault(copyOf(HISTORY_ISSUED));
  mockDocuments.list.mockResolvedValue([REGULAR, HISTORY_ISSUED]);
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  await act(() => onlineManager.setOnline(false));
  expect(row(REGULAR, 'Válido até 27/01/2027')).toBeDisabled();
  expect(
    screen.queryByRole('button', { name: `Opções: ${REGULAR.title}` }),
  ).toBeNull();
  const kept = row(HISTORY_ISSUED, 'Válido até 11/02/2027 · no aparelho');
  expect(kept).toBeEnabled();
  await user.press(dots(HISTORY_ISSUED));
  expect(
    screen.getByRole('button', { name: 'Compartilhar' }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Atualizar/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
});

it('opened without internet, shows only the copies of the device', async () => {
  mockSaved = vault(copyOf(REGULAR));
  onlineManager.setOnline(false);
  await mount();
  expect(await screen.findByText('Guardados no aparelho')).toBeOnTheScreen();
  await user.press(
    row(REGULAR, 'Guardado em 10/12/2026 · válido até 27/01/2027'),
  );
  expect(readerIsOpen()).toBe(true);
  await user.press(
    screen.getByRole('button', { name: 'Compartilhar documento' }),
  );
  expect(mockSharing.share).toHaveBeenCalledWith(PDF);
  await user.press(screen.getByRole('button', { name: 'Fechar documento' }));

  await user.press(dots(REGULAR));
  await user.press(screen.getByRole('button', { name: 'Apagar do aparelho' }));
  await waitFor(() =>
    expect(screen.queryByText('Guardados no aparelho')).toBeNull(),
  );
  expect(mockDocuments.list).not.toHaveBeenCalled();
});

it('aborts a pending PDF on navigation away and ignores its late response', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  await mount();
  await user.press(await findRow(REGULAR, 'Válido até 27/01/2027'));
  const signal = mockDocuments.issue.mock.calls[0][1].signal as AbortSignal;
  mockFocused = false;
  await screen.rerender(<DocumentsPage />);
  expect(signal.aborted).toBe(true);
  await act(() => request.resolve(PDF));
  expect(readerIsOpen()).toBe(false);

  mockFocused = true;
  await screen.rerender(<DocumentsPage />);
  await findRow(REGULAR, 'Válido até 27/01/2027');
  expect(readerIsOpen()).toBe(false);
});

it('forgets the open document when leaving the retained drawer route or switching accounts', async () => {
  await mount();
  await user.press(await findRow(REGULAR, 'Válido até 27/01/2027'));
  await waitFor(() => expect(readerIsOpen()).toBe(true));
  mockFocused = false;
  await screen.rerender(<DocumentsPage />);
  mockFocused = true;
  await screen.rerender(<DocumentsPage />);
  await user.press(await findRow(REGULAR, 'Válido até 27/01/2027'));
  await waitFor(() => expect(readerIsOpen()).toBe(true));
  expect(mockDocuments.issue).toHaveBeenCalledTimes(2);

  mockScope = 'b';
  await screen.rerender(<DocumentsPage />);
  expect(readerIsOpen()).toBe(false);
});

it('reads the list again on pull, and not while the portal is working on a document', async () => {
  await mount();
  await findRow(REGULAR, 'Válido até 27/01/2027');
  const pull = () => {
    const [scroll] = screen.root!.queryAll(node =>
      Boolean(node.props.refreshControl),
    );
    return act(async () => scroll.props.refreshControl.props.onRefresh());
  };
  await pull();
  await waitFor(() => expect(mockDocuments.list).toHaveBeenCalledTimes(2));
  mockDocuments.issue.mockReturnValue(new Promise(() => undefined));
  await user.press(row(REGULAR, 'Válido até 27/01/2027'));
  await pull();
  expect(mockDocuments.list).toHaveBeenCalledTimes(2);
});

const SIGNED_IN = {
  status: 'signedIn' as const,
  account: {
    scope: 'test',
    matricula: 'synthetic',
    name: 'Estudante',
    period: '2026.2',
  },
  error: null,
};

it('holds issuing while the portal is down', async () => {
  const monitor = new PortalMonitor({
    now: Date.now,
    online: () => true,
    active: () => false,
    probe: async () => 503,
    setTimer: () => null,
    clearTimer: () => undefined,
  });
  await renderWithProviders(
    <PortalStatusProvider
      monitor={monitor}
      identity={{
        subscribe: () => () => undefined,
        getSnapshot: () => SIGNED_IN,
      }}
      alert={null}
    >
      <DocumentsPage />
    </PortalStatusProvider>,
    { queryClient: createTestQueryClient() },
  );
  expect(await findRow(REGULAR, 'Válido até 27/01/2027')).toBeEnabled();
  await act(() => monitor.failed('unavailable'));
  expect(row(REGULAR, 'Válido até 27/01/2027')).toBeDisabled();
  expect(row(HISTORY, 'Ainda não emitido')).toBeDisabled();
  expect(
    screen.getByText(/^O Aluno Online não está respondendo/),
  ).toBeOnTheScreen();
});
