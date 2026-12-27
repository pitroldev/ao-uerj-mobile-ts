import {
  buildingLabel,
  floorLabel,
  parseLocation,
} from '@root/modules/campus-map/domain/parseLocation';

/** O que o app entende de uma sala escrita à mão. */
export type RoomReading = {
  /**
   * - `empty`: nada escrito, ou "a definir";
   * - `invalid`: não existe ("5098 G"), e `message` diz por quê;
   * - `block`: uma sala do pavilhão ainda sem o bloco;
   * - `known`: o app sabe onde fica, no mapa ou em outro lugar da UERJ;
   * - `written`: fica como o aluno escreveu.
   */
  kind: 'empty' | 'invalid' | 'block' | 'known' | 'written';
  /** O que fica guardado e vai para a turma: "5098 F", "LEE 09". */
  text: string;
  /** Como aparece no app: "Sala 5098 F", "LEE 09". */
  name: string;
  /** Onde fica, se o app sabe: "Pav. João Lyra Filho · 5º andar · Bloco F". */
  place: string;
  /** Onde fica dentro do prédio ou do campus: "5º andar · Bloco F". */
  spot: string;
  /** O mapa mostra esta sala. */
  onMap: boolean;
  /** Tem número: só assim vai para a turma. */
  numbered: boolean;
  /** O que está errado, só no `invalid`. */
  message?: string;
};

const joined = (parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join(' · ');

/** "sala 502b" → "502 B": sem o "sala", com a letra separada e maiúscula. */
const tidy = (written: string) =>
  written
    .replace(/^sala\s+(?=\d)/i, '')
    .replace(
      /^(\d+)\s*-?\s*([a-z])$/i,
      (_, number: string, letter: string) =>
        `${number} ${letter.toUpperCase()}`,
    );

/**
 * Lê a sala que o aluno escreveu com a regra do mapa. O código da disciplina
 * diz o campus quando o texto não diz ("502 B" numa aula da FFP). O texto que
 * sai daqui, lido de novo, dá a mesma sala.
 */
export function readRoom(
  input: string,
  subjectId?: string | null,
): RoomReading {
  const written = input.replace(/\s+/g, ' ').trim();
  const plain = tidy(written);
  const reading: RoomReading = {
    kind: 'written',
    text: plain,
    name: /^\d/.test(plain) ? `Sala ${plain}` : plain,
    place: '',
    spot: '',
    onMap: false,
    numbered: /\d/.test(plain),
  };
  const result = parseLocation(written, subjectId);
  switch (result.kind) {
    case 'empty':
      return { ...reading, kind: 'empty' };
    case 'invalid':
      return { ...reading, kind: 'invalid', message: result.message };
    case 'elsewhere':
      return {
        ...reading,
        kind: 'known',
        place: result.where,
        spot: result.spot?.label ?? '',
        onMap: Boolean(result.spot),
      };
    case 'room': {
      const block = result.block && `Bloco ${result.block}`;
      const floor = floorLabel(result.floor);
      const number = [result.code, result.block].filter(Boolean).join(' ');
      const main = result.building === 'pjlf';
      return {
        ...reading,
        kind: main && !block ? 'block' : 'known',
        // no Haroldinho, o número sozinho não diz o prédio
        text: main ? number : `${number} ${buildingLabel(result)}`,
        name: `Sala ${number}`,
        place: joined([buildingLabel(result), floor, block]),
        spot: joined([floor, block ?? (!main && buildingLabel(result))]),
        onMap: true,
      };
    }
    case 'place': {
      const block = result.block && `Bloco ${result.block}`;
      const floor = floorLabel(result.floor);
      return {
        ...reading,
        kind: 'known',
        // "Laboratório Minato" perderia o número que o aluno escreveu
        text: /\d/.test(result.label) ? result.label : written,
        name: result.label,
        place: joined([buildingLabel(result), floor, block]),
        spot: joined([floor, block ?? buildingLabel(result)]),
        onMap: true,
      };
    }
    default:
      return reading;
  }
}

/**
 * A sala no formato do Aluno Online ("Sala 5098 F (Pav. João Lyra Filho)",
 * "Sala 178 (FFP)"): o que o mapa, os lembretes e o widget já sabem ler.
 */
export function portalText(room: string, subjectId?: string | null): string {
  const { name, place, onMap } = readRoom(room, subjectId);
  return onMap ? `${name} (${place.split(' · ')[0]})` : name;
}
