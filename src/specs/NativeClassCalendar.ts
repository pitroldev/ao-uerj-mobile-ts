import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * As aulas no calendário do celular, num calendário só do app ("Aulas da
 * UERJ"): android/app/.../calendar e, no iOS,
 * ios/AOUerjMobile/Native/ClassCalendarModule.mm.
 */
export interface Spec extends TurboModule {
  /**
   * `granted`, `denied` (ainda dá para pedir) ou `blocked` (só os Ajustes
   * liberam). O Android só separa `granted` de `denied`.
   */
  permission(): Promise<string>;
  /**
   * Pede o acesso ao calendário. É o caminho do iOS; no Android o pedido sai
   * do `PermissionsAndroid` e aqui só se lê o estado.
   */
  requestPermission(): Promise<string>;
  /**
   * Deixa o calendário do app pronto e sem nenhuma aula: cria um novo ou
   * esvazia o que já existe.
   */
  create(): Promise<void>;
  /**
   * Aplica o JSON de um `CalendarChanges`. `false`: o calendário não existe
   * mais (o aluno o apagou), e nada foi gravado.
   */
  apply(changes: string): Promise<boolean>;
  /**
   * Tira as aulas e o calendário do app. Sem calendário criado, nada; com
   * eventos do próprio aluno nele, só as aulas saem.
   */
  remove(): Promise<void>;
  /**
   * O Google Agenda no celular: `main` (é ele que abre o calendário), `other`
   * (está instalado, ao lado de outro) ou `none`. No iOS, sempre `none`: quem
   * mostra as aulas é o Calendário.
   */
  googleCalendar(): Promise<string>;
  /**
   * Abre as configurações do Google Agenda, onde o aluno liga a conta do app.
   * `false`: não deu para abrir.
   */
  openGoogleCalendar(): Promise<boolean>;
}

export default TurboModuleRegistry.get<Spec>('ClassCalendar');
