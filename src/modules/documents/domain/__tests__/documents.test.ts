import {
  daysUntilValidity,
  documentType,
  heldPdf,
  pairSaved,
  type HeldPdf,
} from '../documents';
import type { DocumentPdf, SavedDocument, StudentDocument } from '../models';

const pdf = (name: string): DocumentPdf => ({
  base64: name,
  filename: `${name}.pdf`,
  mimeType: 'application/pdf',
});

function document(id: string): StudentDocument {
  const revision = id.split(':')[2];
  const exists = revision !== '0';
  return {
    id,
    title: 'Histórico Escolar',
    validUntil: exists ? '11/02/2027' : null,
    hasExistingDocument: exists,
    canIssue: true,
    canDelete: exists,
    revision: exists ? revision : null,
  };
}

const copy = (id: string): SavedDocument => ({
  id,
  title: 'Histórico Escolar',
  validUntil: null,
  savedAt: 1,
  pdf: pdf(id),
});

it('reads the type from an id whose version may have dots and dashes', () => {
  expect(documentType('8:0:abc-1.2')).toBe('8:0');
  expect(documentType('5:0:0')).toBe('5:0');
});

describe('daysUntilValidity', () => {
  const NOON_OCT_17 = new Date(2026, 9, 17, 12, 0).getTime();

  it.each([
    ['17/10/2026', 0],
    ['18/10/2026', 1],
    ['20/10/2026', 3],
    ['16/10/2026', -1],
    ['01/01/2027', 76],
  ])('%s is %p days away', (validity, days) => {
    expect(daysUntilValidity(validity, NOON_OCT_17)).toBe(days);
  });

  it.each([null, '', '2026-10-20', '31/02/2026', '20/10/26'])(
    'has no answer for %p',
    validity => {
      expect(daysUntilValidity(validity, NOON_OCT_17)).toBeNull();
    },
  );
});

describe('the PDF already in memory', () => {
  const held = (item: Partial<HeldPdf>): HeldPdf => ({
    type: '8:0',
    id: '8:0:first',
    known: ['8:0:first', '5:0:0'],
    at: 100,
    pdf: pdf('held'),
    ...item,
  });

  it('is found by the version it was asked for', () => {
    expect(heldPdf([held({})], document('8:0:first'), 200)).toEqual({
      pdf: pdf('held'),
      issuedNow: false,
    });
    // a mesma lista, com outra versão do tipo que já estava lá
    expect(
      heldPdf(
        [held({ known: ['8:0:first', '8:0:second'] })],
        document('8:0:second'),
        200,
      ),
    ).toBeNull();
    expect(heldPdf([held({})], document('6:0:first'), 200)).toBeNull();
  });

  it('follows a document issued now to the version the list shows later', () => {
    const issued = [held({ type: '5:0', id: '5:0:0' })];
    // a lista ainda não foi lida de novo
    expect(heldPdf(issued, document('5:0:0'), 50)?.issuedNow).toBe(true);
    expect(heldPdf(issued, document('5:0:new'), 200)).toEqual({
      pdf: pdf('held'),
      issuedNow: true,
    });
    // excluído no site: a lista nova diz que não há documento
    expect(heldPdf(issued, document('5:0:0'), 200)).toBeNull();
  });

  it('gives the new version after a swap, never the deleted one', () => {
    const renewed = [held({ id: null })];
    expect(heldPdf(renewed, document('8:0:first'), 50)).toBeNull();
    expect(heldPdf(renewed, document('8:0:second'), 200)?.issuedNow).toBe(true);
  });
});

it('pairs each copy with its version and leaves the others apart', () => {
  const catalog = [
    document('5:0:0'),
    document('8:0:new'),
    document('6:0:a'),
    document('6:0:b'),
  ];
  const { listed, copies } = pairSaved(catalog, [
    copy('8:0:old'),
    copy('8:0:new'),
    copy('5:0:0'),
  ]);
  expect(listed.map(({ saved, only }) => [saved?.id ?? null, only])).toEqual([
    // a cópia de um documento que não existe mais não é a do próximo
    [null, true],
    ['8:0:new', true],
    [null, false],
    [null, false],
  ]);
  expect(copies.map(({ id }) => id)).toEqual(['8:0:old', '5:0:0']);
  // sem a lista (sem internet, portal fora), sobram as cópias
  expect(pairSaved(undefined, [copy('8:0:new')])).toEqual({
    listed: [],
    copies: [copy('8:0:new')],
  });
});
