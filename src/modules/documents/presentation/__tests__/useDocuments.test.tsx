import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { createTestQueryClient, createWrapper } from '@root/test-utils/render';
import type { IdentityState } from '@root/modules/identity/domain/types';
import { AppError } from '@root/shared/errors/AppError';
import type { DocumentPdf, StudentDocument } from '../../domain/models';
import { useDocuments, type Outcome } from '../useDocuments';

const mockDocuments = {
  list: jest.fn(),
  issue: jest.fn(),
  remove: jest.fn(),
  renew: jest.fn(),
};
const mockSharing = { share: jest.fn() };
let mockIdentity: IdentityState;
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => mockIdentity,
  useAppServices: () => ({
    documents: mockDocuments,
    documentSharing: mockSharing,
  }),
}));

/** O documento emitido, e como ele aparece antes de emitir. */
const DOCUMENT: StudentDocument = {
  id: '10:1:900',
  title: 'Declaração de aluno regular',
  validUntil: '16/11/2026',
  hasExistingDocument: true,
  canIssue: true,
  canDelete: true,
  revision: 'revision-1',
};
const NOT_ISSUED: StudentDocument = {
  ...DOCUMENT,
  id: '10:1:0',
  validUntil: null,
  hasExistingDocument: false,
  canDelete: false,
  revision: null,
};
const REISSUED: StudentDocument = {
  ...DOCUMENT,
  id: '10:1:901',
  validUntil: '27/01/2027',
  revision: 'revision-2',
};
function pdf(base64: string): DocumentPdf {
  return { base64, filename: 'documento.pdf', mimeType: 'application/pdf' };
}
const PDF = pdf('JVBERi0=');
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}
function setup() {
  const client = createTestQueryClient();
  return renderHook(() => useDocuments(), {
    wrapper: createWrapper({ queryClient: client }),
  }).then(hook => ({ ...hook, client }));
}
/** A tela já com a lista do portal. */
async function listed(...documents: StudentDocument[]) {
  mockDocuments.list.mockResolvedValue(documents);
  const hook = await setup();
  await waitFor(() =>
    expect(hook.result.current.query.data).toEqual(documents),
  );
  return hook;
}
function switchTo(scope: string) {
  mockIdentity = {
    ...mockIdentity,
    status: 'signedIn',
    account: { ...mockIdentity.account!, scope },
  };
}
beforeEach(() => {
  onlineManager.setOnline(true);
  mockIdentity = {
    status: 'signedIn',
    error: null,
    account: { scope: 'a', period: '2026.2', matricula: '1', name: 'Marina' },
  };
  mockDocuments.list.mockReset().mockResolvedValue([DOCUMENT]);
  mockDocuments.issue.mockReset().mockResolvedValue(PDF);
  mockDocuments.remove.mockReset().mockResolvedValue(undefined);
  mockDocuments.renew.mockReset().mockResolvedValue(PDF);
  mockSharing.share.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  onlineManager.setOnline(true);
});

it('scopes the catalogue to the account and keeps the PDFs out of both caches', async () => {
  const { result, client } = await listed(DOCUMENT);
  expect(client.getQueryData(['documents', 'a', '2026.2', 'catalog'])).toEqual([
    DOCUMENT,
  ]);
  let outcome: Outcome<DocumentPdf> = null;
  await act(async () => {
    outcome = await result.current.load(DOCUMENT);
  });
  expect(outcome).toEqual({ value: PDF });
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map(q => q.state.data),
    ),
  ).not.toContain(PDF.base64);
  expect(client.getMutationCache().getAll()).toHaveLength(0);
});

it('locks duplicate taps synchronously and opens the same PDF again without the portal', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  const { result } = await listed(DOCUMENT);
  let first!: Promise<Outcome<DocumentPdf>>;
  let second!: Promise<Outcome<DocumentPdf>>;
  await act(() => {
    first = result.current.load(DOCUMENT);
    second = result.current.load(DOCUMENT);
  });
  expect(result.current.operation).toEqual({ kind: 'open', id: DOCUMENT.id });
  expect(await second).toBeNull();
  await act(async () => {
    request.resolve(PDF);
    expect(await first).toEqual({ value: PDF });
  });
  expect(result.current.operation).toBeNull();
  await act(() => onlineManager.setOnline(false));
  await act(async () =>
    expect(await result.current.load(DOCUMENT)).toEqual({ value: PDF }),
  );
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);
});

it('knows the document issued now before and after the portal gives it a number', async () => {
  const again = deferred<StudentDocument[]>();
  const { result } = await listed(NOT_ISSUED);
  mockDocuments.list.mockReturnValue(again.promise);
  expect(result.current.holding(NOT_ISSUED)).toBeNull();
  await act(() => result.current.load(NOT_ISSUED));
  expect(result.current.query.data).toEqual([NOT_ISSUED]);
  expect(result.current.holding(NOT_ISSUED)).toEqual({
    pdf: PDF,
    issuedNow: true,
  });
  await act(() => again.resolve([DOCUMENT]));
  await waitFor(() => expect(result.current.query.data).toEqual([DOCUMENT]));
  expect(result.current.holding(DOCUMENT)).toEqual({
    pdf: PDF,
    issuedNow: true,
  });
});

it('swaps the document for one issued today and says how it is in the list', async () => {
  const today = pdf('bm92bw==');
  mockDocuments.renew.mockResolvedValue(today);
  const { result } = await listed(DOCUMENT);
  await act(() => result.current.load(DOCUMENT));
  mockDocuments.list.mockResolvedValue([REISSUED]);
  await act(async () =>
    expect(await result.current.renew(DOCUMENT)).toEqual({
      value: { pdf: today, document: REISSUED },
    }),
  );
  expect(mockDocuments.renew).toHaveBeenCalledWith(
    { id: DOCUMENT.id, revision: 'revision-1' },
    { signal: expect.any(AbortSignal) },
  );
  expect(result.current.holding(REISSUED)).toEqual({
    pdf: today,
    issuedNow: true,
  });
});

it('hands over the new PDF even when the list does not answer', async () => {
  const { result } = await listed(DOCUMENT);
  mockDocuments.list.mockRejectedValue(new AppError('PORTAL_LAYOUT_CHANGED'));
  await act(async () =>
    expect(await result.current.renew(DOCUMENT)).toEqual({
      value: { pdf: PDF, document: null },
    }),
  );
});

it('aborts in-flight work and drops its result when the account changes', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  const { result, rerender } = await listed(DOCUMENT);
  let first!: Promise<Outcome<DocumentPdf>>;
  await act(() => {
    first = result.current.load(DOCUMENT);
  });
  const signal = mockDocuments.issue.mock.calls[0][1].signal as AbortSignal;
  switchTo('b');
  await rerender({});
  expect(signal.aborted).toBe(true);
  await act(async () => {
    request.resolve(PDF);
    expect(await first).toBeNull();
  });
  expect(result.current.holding(DOCUMENT)).toBeNull();
  expect(result.current.operation).toBeNull();
});

it('aborts pending work when leaving the screen', async () => {
  const request = deferred<DocumentPdf>();
  mockDocuments.issue.mockReturnValue(request.promise);
  const { result, unmount } = await listed(DOCUMENT);
  let first!: Promise<Outcome<DocumentPdf>>;
  await act(() => {
    first = result.current.load(DOCUMENT);
  });
  const signal = mockDocuments.issue.mock.calls[0][1].signal as AbortSignal;
  await unmount();
  expect(signal.aborted).toBe(true);
  request.resolve(PDF);
  expect(await first).toBeNull();
});

it('forgets the previous PDF even when returning to the same account', async () => {
  const { result, rerender } = await listed(DOCUMENT);
  await act(() => result.current.load(DOCUMENT));
  expect(result.current.holding(DOCUMENT)?.pdf).toEqual(PDF);
  const signedIn = mockIdentity;
  mockIdentity = { status: 'signedOut', account: null, error: null };
  await rerender({});
  expect(result.current.holding(DOCUMENT)).toBeNull();
  mockIdentity = signedIn;
  await rerender({});
  expect(result.current.holding(DOCUMENT)).toBeNull();
});

it('refreshes the catalogue after a lost mutation response without repeating the mutation', async () => {
  mockDocuments.remove.mockRejectedValue(new Error('connection lost'));
  const { result } = await listed(DOCUMENT);
  mockDocuments.list.mockResolvedValue([NOT_ISSUED]);
  await act(async () =>
    expect(await result.current.remove(DOCUMENT)).toEqual({
      error: new Error('connection lost'),
    }),
  );
  await waitFor(() => expect(result.current.query.data).toEqual([NOT_ISSUED]));
  expect(mockDocuments.remove).toHaveBeenCalledTimes(1);
});

it('deletes only the selected revision, forgets its PDF and reads the list again', async () => {
  const { result } = await listed(DOCUMENT);
  await act(() => result.current.load(DOCUMENT));
  mockDocuments.list.mockResolvedValue([NOT_ISSUED]);
  await act(async () =>
    expect(await result.current.remove(DOCUMENT)).toEqual({ value: undefined }),
  );
  expect(mockDocuments.remove).toHaveBeenCalledWith(
    { id: DOCUMENT.id, revision: 'revision-1' },
    { signal: expect.any(AbortSignal) },
  );
  expect(result.current.query.data).toEqual([NOT_ISSUED]);
  expect(result.current.holding(DOCUMENT)).toBeNull();
  expect(result.current.holding(NOT_ISSUED)).toBeNull();
});

it('does not retry issuing errors or queue portal work while offline', async () => {
  mockDocuments.issue.mockRejectedValue(new Error('offline'));
  const { result } = await listed(DOCUMENT);
  await act(async () =>
    expect(await result.current.load(DOCUMENT)).toEqual({
      error: new Error('offline'),
    }),
  );
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);
  await act(() => onlineManager.setOnline(false));
  const offline = { error: new AppError('NETWORK') };
  await act(async () => {
    expect(await result.current.load(DOCUMENT)).toEqual(offline);
    expect(await result.current.remove(DOCUMENT)).toEqual(offline);
    expect(await result.current.renew(DOCUMENT)).toEqual(offline);
  });
  expect(mockDocuments.issue).toHaveBeenCalledTimes(1);
  expect(mockDocuments.remove).not.toHaveBeenCalled();
  expect(mockDocuments.renew).not.toHaveBeenCalled();
});

it('does not ask the portal for a type it is not offering', async () => {
  const closed = { ...NOT_ISSUED, canIssue: false };
  const { result } = await listed(closed);
  await act(async () =>
    expect(await result.current.load(closed)).toEqual({
      error: new AppError('DOCUMENT_UNAVAILABLE'),
    }),
  );
  expect(mockDocuments.issue).not.toHaveBeenCalled();
});

it('opens one app chooser at a time, and tells when it did not open', async () => {
  const chooser = deferred<void>();
  mockSharing.share.mockReturnValueOnce(chooser.promise);
  const { result } = await listed(DOCUMENT);
  const first = result.current.share(PDF);
  expect(await result.current.share(PDF)).toBeNull();
  chooser.resolve();
  expect(await first).toEqual({ value: undefined });
  mockSharing.share.mockRejectedValueOnce(new Error('no apps'));
  expect(await result.current.share(PDF)).toEqual({
    error: new Error('no apps'),
  });
  expect(mockSharing.share).toHaveBeenCalledTimes(2);
  expect(mockSharing.share).toHaveBeenLastCalledWith(PDF);
});
