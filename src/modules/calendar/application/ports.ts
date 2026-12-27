import type { AcademicTerm } from '@root/modules/academics/domain/rules/term';
import type { CalendarChanges } from '../domain/classCalendar';

/** `denied`: ainda dá para pedir. `blocked`: só as configurações liberam. */
export type CalendarPermission = 'granted' | 'denied' | 'blocked';

/**
 * O Google Agenda no celular. `main`: é ele que abre o calendário; `other`:
 * está instalado, ao lado de outro; `none`: não está (e sempre, no iPhone).
 */
export type GoogleCalendar = 'main' | 'other' | 'none';

/** O calendário do app no calendário do celular (módulo nativo). */
export interface ClassCalendarDevicePort {
  permission(): Promise<CalendarPermission>;
  requestPermission(): Promise<CalendarPermission>;
  /** Deixa o calendário do app pronto e sem nenhuma aula. */
  create(): Promise<void>;
  /** `false`: o aluno apagou o calendário, e nada foi gravado. */
  apply(changes: CalendarChanges): Promise<boolean>;
  /** Tira as aulas e o calendário; sem calendário criado, nada. */
  remove(): Promise<void>;
  /**
   * O Google Agenda só mostra as aulas depois que o aluno liga a conta
   * "AO UERJ" nele, e não diz ao app se ela está ligada.
   */
  googleCalendar(): Promise<GoogleCalendar>;
  /** Abre as configurações do Google Agenda. `false`: não abriu. */
  openGoogleCalendar(): Promise<boolean>;
}

/** Conta ativa, com o período como o portal informou ("current" sem ele). */
export type CalendarAccount = { scope: string; period: string };

/** O que o aviso remoto diz sobre as aulas no calendário. */
export type CalendarStatus = {
  terms: readonly AcademicTerm[];
  /** Desligado à distância: não se adiciona nem se atualiza, só se tira. */
  disabled: boolean;
};
