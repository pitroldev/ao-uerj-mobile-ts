import type { ListedDocument } from '@root/modules/documents/domain/documents';
import type {
  SavedDocument,
  StudentDocument,
} from '@root/modules/documents/domain/models';

import { documentOptions } from '../documentOptions';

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
const COPY: SavedDocument = {
  id: ISSUED.id,
  title: ISSUED.title,
  validUntil: ISSUED.validUntil,
  savedAt: NOW,
  pdf: { base64: '', filename: 'a.pdf', mimeType: 'application/pdf' },
};
const AT_HAND = { ready: false, reachable: true, canKeep: true, now: NOW };
function item(
  change: Partial<StudentDocument> = {},
  rest: Partial<ListedDocument> = {},
): ListedDocument {
  return {
    document: { ...ISSUED, ...change },
    saved: null,
    only: true,
    ...rest,
  };
}

it('offers everything for an issued document', () => {
  expect(documentOptions(item(), AT_HAND)).toEqual([
    'share',
    'keep',
    'renew',
    'remove',
  ]);
});

it('offers nothing before the document is issued', () => {
  const blank = item({ hasExistingDocument: false, canDelete: false });
  expect(documentOptions(blank, AT_HAND)).toEqual([]);
});

it('without the portal, offers only what the phone already has', () => {
  const away = { ...AT_HAND, reachable: false };
  expect(documentOptions(item(), away)).toEqual([]);
  expect(documentOptions(item(), { ...away, ready: true })).toEqual([
    'share',
    'keep',
  ]);
});

it('does not renew what it could not issue again', () => {
  expect(documentOptions(item({ canIssue: false }), AT_HAND)).toEqual([
    'remove',
  ]);
  expect(documentOptions(item({ canDelete: false }), AT_HAND)).toEqual([
    'share',
    'keep',
  ]);
  // duas versões do mesmo tipo: a outra continuaria no portal
  expect(documentOptions(item({}, { only: false }), AT_HAND)).toEqual([
    'share',
    'keep',
    'remove',
  ]);
});

it('does not keep an expired document, but lets the student take it off the device', () => {
  const expired = { validUntil: '27/12/2026' };
  expect(documentOptions(item(expired), AT_HAND)).not.toContain('keep');
  expect(
    documentOptions(item(expired, { saved: COPY }), {
      ...AT_HAND,
      ready: true,
    }),
  ).toContain('keep');
});

it('does not promise to keep it where the phone cannot encrypt', () => {
  expect(documentOptions(item(), { ...AT_HAND, canKeep: false })).toEqual([
    'share',
    'renew',
    'remove',
  ]);
});
