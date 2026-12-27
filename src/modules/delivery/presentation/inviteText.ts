import { inviteLinks, type InviteSource } from '../domain/invite';

/**
 * Um convite: o texto que o aluno manda (na voz dele, editável no app de
 * destino) e a origem, que vai no link.
 */
export type Invite = { source: InviteSource; text: string };

const APP =
  'Tô usando o AO UERJ: grade, notas, quanto falta na PF e aviso de nota nova, tudo no celular. É grátis, para Android e iPhone:';

/** Do menu e do Sobre: o app inteiro. */
export const appInvite = (source: 'menu' | 'sobre'): Invite => ({
  source,
  text: APP,
});

/** Da conversa de uma turma no mural, ainda vazia. */
export function muralInvite(
  subject: string,
  classNumber: string | number | null | undefined,
): Invite {
  const turma =
    classNumber === null || classNumber === undefined || classNumber === ''
      ? ''
      : ` (turma ${classNumber})`;
  return {
    source: 'mural',
    text: `Abri o mural de ${subject}${turma} no AO UERJ. Entra lá pra gente trocar material, links e datas de prova:`,
  };
}

/** Do Agora no campus sem avisos. */
export const CAMPUS_INVITE: Invite = {
  source: 'campus',
  text: 'No AO UERJ, quem está no campus avisa fila do bandejão, elevador parado e Wi-Fi fora. Quanto mais gente, mais avisos. É grátis, para Android e iPhone:',
};

/** O mesmo convite para São Gonçalo, que não tem elevador nem portão no app. */
export const SAO_GONCALO_INVITE: Invite = {
  source: 'campus',
  text: 'No AO UERJ, quem está na FFP avisa fila do bandejão, falta de luz e Wi-Fi fora. Quanto mais gente, mais avisos. É grátis, para Android e iPhone:',
};

/** Da Companhia agora, sem o horário nem o local de encontro do aluno. */
export const COMPANION_INVITE: Invite = {
  source: 'companhia',
  text: 'No AO UERJ dá pra combinar a volta em grupo depois da aula, até a Estação Maracanã ou o ponto de ônibus. É grátis para Android e iPhone:',
};

/** A mensagem inteira, com os links das duas lojas no fim. */
export const inviteMessage = (invite: Invite): string =>
  `${invite.text}\n${inviteLinks(invite.source)}`;

/** A legenda que vai junto com a imagem da grade. */
export const scheduleCaption = (period?: string | null): string =>
  `Minha grade${period ? ` de ${period}` : ''}, feita no app AO UERJ:\n${inviteLinks('grade')}`;

/** A legenda da grade planejada no Gerador de Grade. */
export const plannedScheduleCaption = (): string =>
  `Minha grade planejada no gerador do app AO UERJ:\n${inviteLinks('gerador')}`;
