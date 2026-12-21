import type { IconName } from '@components/ui/Icon/glyphs';
import { AppError, errorMessage } from '@root/shared/errors/AppError';
import {
  CompanionError,
  type CompanionCall,
  type DestinationId,
  type Membership,
  type PhraseId,
  type ReportReason,
  type SpotId,
} from '../domain/companion';
import type { CompanionReminderKey } from '../domain/reminders';

/** Onde fica cada ponto de encontro no Mapa do app (um lugar ou um desenho). */
export type MapAnchor = { place: string } | { shape: string };

export const SPOT_TEXT: Readonly<
  Record<
    SpotId,
    { name: string; short: string; detail: string; map: MapAnchor }
  >
> = {
  ru: {
    name: 'Restaurante Universitário (RU)',
    short: 'RU',
    detail: 'Na entrada do restaurante, no Centro Cultural',
    map: { place: 'ru' },
  },
  lago: {
    name: 'Lago dos Peixinhos',
    short: 'Lago dos Peixinhos',
    detail: 'No pátio entre os blocos A e B',
    map: { shape: 'lago-dos-peixinhos' },
  },
  concha: {
    name: 'Concha Acústica',
    short: 'Concha Acústica',
    detail: 'Em frente à Concha Acústica Marielle Franco',
    map: { place: 'concha' },
  },
  'portao-1': {
    name: 'Portão 1, do lado de dentro',
    short: 'Portão 1',
    detail: 'Av. Rei Pelé (Radial Oeste), saída para a Estação Maracanã',
    map: { place: 'portao-metro' },
  },
  'portao-5': {
    name: 'Portão 5, do lado de dentro',
    short: 'Portão 5',
    detail: 'Rua São Francisco Xavier, 524',
    map: { place: 'portao-sfx' },
  },
};

export const DESTINATION_TEXT: Readonly<
  Record<
    DestinationId,
    {
      name: string;
      /** "Volta para o metrô". */
      short: string;
      icon: IconName;
      /** Por onde se sai do campus. */
      exit: SpotId;
      /** O lugar do destino no Mapa, quando ele aparece no desenho. */
      place?: string;
    }
  >
> = {
  metro: {
    name: 'Estação Maracanã · Metrô Linha 2',
    short: 'metrô',
    icon: 'subway',
    exit: 'portao-1',
    place: 'metro',
  },
  trem: {
    name: 'Estação Maracanã · Trens',
    short: 'trem',
    icon: 'train',
    exit: 'portao-1',
    place: 'trem',
  },
  onibus: {
    name: 'Ponto de ônibus da São Francisco Xavier',
    short: 'ponto de ônibus',
    icon: 'directions_bus',
    exit: 'portao-5',
  },
};

export const PHRASE_TEXT: Readonly<Record<PhraseId, string>> = {
  on_my_way: 'Estou indo',
  at_spot: 'Cheguei no ponto',
  late: 'Atrasei 5 min',
  home_safe: 'Cheguei em casa',
};

/** "Não vou mais" é sair da chamada, com o mesmo lugar dos recados. */
export const LEAVE_PHRASE = 'Não vou mais';

export const REASON_TEXT: Readonly<Record<ReportReason, string>> = {
  harassment: 'Assédio ou ofensa',
  strange: 'Comportamento estranho',
  spam: 'Spam ou propaganda',
  other: 'Outro motivo',
};

const pad = (value: number) => String(value).padStart(2, '0');

/** "12:30", "9:05" (o formato dos horários da UERJ no app). */
export function clockText(ms: number): string {
  const date = new Date(ms);
  return `${date.getHours()}:${pad(date.getMinutes())}`;
}

type CallLike = Pick<CompanionCall, 'kind' | 'at' | 'spot' | 'destination'>;

/** Título de um grupo de volta ainda ativo de uma versão anterior. */
export function callTitle(call: CallLike): string {
  const time = clockText(call.at);
  if (call.kind === 'home' && call.destination)
    return `Grupo para o ${DESTINATION_TEXT[call.destination].short}, ${time}`;
  return `Grupo de volta, ${time}`;
}

/** "1 vai", "3 vão". */
export const goingText = (going: number) =>
  `${going} ${going === 1 ? 'vai' : 'vão'}`;

/** "1 vaga", "4 vagas". */
export const seatsText = (seats: number) =>
  `${seats} ${seats === 1 ? 'vaga' : 'vagas'}`;

export function companionErrorMessage(error: unknown, kind?: 'home'): string {
  if (error instanceof CompanionError) {
    switch (error.refusal) {
      case 'gone':
        return 'Esse grupo já acabou ou saiu do ar.';
      case 'full':
        return 'Esse grupo lotou. Confira a próxima saída.';
      case 'closed':
        return 'O prazo passou. Confira a próxima saída.';
      case 'ended':
        return 'O grupo foi encerrado.';
      case 'contact':
        return 'Combine o encontro sem telefone, @ ou links.';
      case 'not_member':
        return 'Você não está mais nesse grupo.';
      case 'removed':
        return kind
          ? 'Quem abriu tirou você deste grupo.'
          : 'Quem abriu tirou você daqui.';
      case 'not_host':
        return 'Só quem abriu pode tirar alguém.';
      case 'member_gone':
        return 'Essa pessoa já tinha saído.';
      case 'already_member':
        return 'Você já está nesse grupo por outro aparelho.';
      case 'busy':
        return 'Tem muita gente combinando a volta agora. Tente de novo em alguns minutos.';
      default:
        return 'Não deu certo. Tente de novo.';
    }
  }
  if (error instanceof AppError && error.code === 'STUDENT_PROOF_UNAVAILABLE')
    return 'Não foi possível confirmar agora que você é aluno da UERJ. Abra o app com a internet ligada e tente de novo mais tarde.';
  return errorMessage(error);
}

/** Os textos dos lembretes agendados no aparelho. */
export function companionReminderText(
  membership: Membership,
  key: CompanionReminderKey,
): { title: string; body: string } {
  const spot = SPOT_TEXT[membership.spot];
  const time = clockText(membership.at);
  if (key === 'arrived')
    return {
      title: 'Chegou bem?',
      body: 'Se quiser, avise quem voltou com você: é um toque em "Cheguei em casa".',
    };
  const destination = membership.destination
    ? ` · destino ${DESTINATION_TEXT[membership.destination].name}`
    : '';
  return {
    title: 'Seu grupo sai em 10 min',
    body: `${spot.name}, ${time}${destination}.`,
  };
}
