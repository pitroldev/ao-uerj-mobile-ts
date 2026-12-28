import type {
  SavedDocument,
  StudentDocument,
} from '@root/modules/documents/domain/models';

import { copyStatus, documentStatus, workingText } from '../documentText';

const NOW = new Date(2026, 11, 28, 14, 5).getTime();
const ISSUED: StudentDocument = {
  id: '10:1:900',
  title: 'Histórico Escolar',
  validUntil: '11/02/2027',
  hasExistingDocument: true,
  canIssue: true,
  canDelete: true,
  revision: 'r1',
};
const NOT_ISSUED: StudentDocument = {
  ...ISSUED,
  id: '10:1:0',
  validUntil: null,
  hasExistingDocument: false,
  canDelete: false,
  revision: null,
};
const IN_PORTAL = {
  ready: false,
  saved: false,
  issuedNow: false,
  reachable: true,
  now: NOW,
};

it.each([
  ['11/02/2027', 'Válido até 11/02/2027', 'muted'],
  ['12/01/2027', 'Válido até 12/01/2027', 'muted'],
  ['11/01/2027', 'Vence em 14 dias', 'warn'],
  ['30/12/2026', 'Vence em 2 dias', 'warn'],
  ['29/12/2026', 'Vence amanhã', 'warn'],
  ['28/12/2026', 'Vence hoje', 'warn'],
  ['27/12/2026', 'Venceu em 27/12/2026', 'warn'],
  [null, 'Já emitido', 'muted'],
])('with the validity %p it reads %p', (validUntil, text, tone) => {
  expect(documentStatus({ ...ISSUED, validUntil }, IN_PORTAL)).toEqual({
    text,
    tone,
  });
});

it('invites to issue only when the portal can answer', () => {
  expect(documentStatus(NOT_ISSUED, IN_PORTAL).text).toBe('Toque para emitir');
  expect(
    documentStatus(NOT_ISSUED, { ...IN_PORTAL, reachable: false }).text,
  ).toBe('Ainda não emitido');
  expect(
    documentStatus({ ...NOT_ISSUED, canIssue: false }, IN_PORTAL).text,
  ).toBe('Indisponível no momento');
});

it('says that the document is from today, with the validity as soon as it is known', () => {
  const now = { ...IN_PORTAL, ready: true, issuedNow: true };
  expect(documentStatus(NOT_ISSUED, now)).toEqual({
    text: 'Emitido hoje',
    tone: 'good',
  });
  expect(documentStatus(ISSUED, now)).toEqual({
    text: 'Emitido hoje · válido até 11/02/2027',
    tone: 'good',
  });
});

it('says which ones are on the device', () => {
  const kept = { ...IN_PORTAL, ready: true, saved: true };
  expect(documentStatus(ISSUED, kept).text).toBe(
    'Válido até 11/02/2027 · no aparelho',
  );
  // as três coisas não cabem numa linha: a validade volta na próxima visita
  expect(documentStatus(ISSUED, { ...kept, issuedNow: true })).toEqual({
    text: 'Emitido hoje · no aparelho',
    tone: 'good',
  });
  // guardado, abre mesmo se o portal deixou de oferecer
  expect(
    documentStatus({ ...ISSUED, canIssue: false, validUntil: null }, kept).text,
  ).toBe('Já emitido · no aparelho');
});

it('describes a copy that is only on the device', () => {
  const copy: SavedDocument = {
    id: '10:1:900',
    title: 'Histórico Escolar',
    validUntil: '11/02/2027',
    savedAt: new Date(2026, 11, 10, 9).getTime(),
    pdf: { base64: '', filename: 'a.pdf', mimeType: 'application/pdf' },
  };
  expect(copyStatus(copy, NOW)).toEqual({
    text: 'Guardado em 10/12/2026 · válido até 11/02/2027',
    tone: 'muted',
  });
  expect(copyStatus({ ...copy, validUntil: '20/12/2026' }, NOW)).toEqual({
    text: 'Guardado em 10/12/2026 · venceu em 20/12/2026',
    tone: 'warn',
  });
  expect(copyStatus({ ...copy, validUntil: null }, NOW).text).toBe(
    'Guardado em 10/12/2026',
  );
});

it('tells what is going on with the document', () => {
  expect(workingText('open', NOT_ISSUED)).toBe('Emitindo…');
  expect(workingText('open', ISSUED)).toBe('Abrindo…');
  expect(workingText('share', ISSUED)).toBe('Abrindo…');
  expect(workingText('save', ISSUED)).toBe('Guardando…');
  expect(workingText('renew', ISSUED)).toBe('Trocando pelo de hoje…');
  expect(workingText('remove', ISSUED)).toBe('Excluindo…');
});
