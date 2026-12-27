import { portalText, readRoom } from '../roomReading';

const FFP = 'FFP03-10932';

describe('reading a room the student wrote', () => {
  it.each([
    ['5098 F', '5098 F', 'Sala 5098 F', '5º andar · Bloco F'],
    ['sala 5098f', '5098 F', 'Sala 5098 F', '5º andar · Bloco F'],
    ['5098 bloco f', '5098 F', 'Sala 5098 F', '5º andar · Bloco F'],
    ['lee 9', 'LEE 9', 'LEE 9', '5º andar · Bloco F'],
    ['rav 62', 'RAV-62 F', 'Sala RAV-62 F', '6º andar · Bloco F'],
    ['312 haroldinho', '312 Haroldinho', 'Sala 312', '3º andar · Haroldinho'],
    ['coart 3', 'COART 3', 'COART 3', '2º andar · Centro Cultural'],
  ])('knows %s', (written, text, name, spot) => {
    expect(readRoom(written)).toMatchObject({
      kind: 'known',
      text,
      name,
      spot,
      onMap: true,
      numbered: true,
    });
  });

  it('reads its own text back as the same room', () => {
    for (const written of ['5098 f', '312 haroldinho', 'lee 09', 'rav 64']) {
      const first = readRoom(written);
      expect(readRoom(first.text)).toEqual(first);
    }
  });

  it('asks for the block of a pavilion room that has none', () => {
    expect(readRoom('5098')).toMatchObject({
      kind: 'block',
      text: '5098',
      name: 'Sala 5098',
      spot: '5º andar',
    });
  });

  it('says why a room does not exist', () => {
    expect(readRoom('5098 G')).toMatchObject({
      kind: 'invalid',
      message: 'Os blocos do pavilhão vão de A a F.',
    });
  });

  it('keeps a room of another campus as written, with the place', () => {
    expect(readRoom('412b', FFP)).toMatchObject({
      kind: 'known',
      text: '412 B',
      name: 'Sala 412 B',
      place: 'FFP · São Gonçalo',
      spot: '',
      onMap: false,
    });
    expect(readRoom('12', 'FEBF07-1')).toMatchObject({
      kind: 'known',
      place: 'FEBF · Caxias',
      onMap: false,
    });
  });

  it.each([
    ['178', '178', 'Sala 178', 'Térreo · Bloco A'],
    ['502b', '502 B', 'Sala 502 B', 'Bloco C'],
    ['sala 12 bloco b', '12 bloco b', 'Sala 12 bloco b', 'Bloco B'],
    ['Auditório', 'Auditório', 'Auditório', 'Auditório'],
  ])(
    'finds %s on the map of São Gonçalo and reads it back',
    (written, text, name, spot) => {
      const reading = readRoom(written, FFP);
      expect(reading).toMatchObject({
        kind: 'known',
        text,
        name,
        place: 'FFP · São Gonçalo',
        spot,
        onMap: true,
      });
      expect(readRoom(reading.text, FFP)).toEqual(reading);
    },
  );

  it('keeps what it does not know as written', () => {
    expect(readRoom('  Auditório   11 ')).toMatchObject({
      kind: 'written',
      text: 'Auditório 11',
      name: 'Auditório 11',
      place: '',
      numbered: true,
    });
    expect(readRoom('Sala do DA')).toMatchObject({
      kind: 'written',
      name: 'Sala do DA',
      numbered: false,
    });
  });

  it.each(['', '   ', 'a definir', 'não informada'])(
    'takes "%s" as nothing written',
    written => {
      expect(readRoom(written).kind).toBe('empty');
    },
  );

  it('writes the room like Aluno Online does', () => {
    expect(portalText('5098 F')).toBe('Sala 5098 F (Pav. João Lyra Filho)');
    expect(portalText('312 Haroldinho')).toBe('Sala 312 (Haroldinho)');
    expect(portalText('178', FFP)).toBe('Sala 178 (FFP)');
    expect(portalText('412 B', FFP)).toBe('Sala 412 B');
    expect(portalText('Auditório 11')).toBe('Auditório 11');
  });
});
