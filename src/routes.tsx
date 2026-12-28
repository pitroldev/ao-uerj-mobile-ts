import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  createDrawerNavigator,
  type DrawerContentComponentProps,
} from '@react-navigation/drawer';
import { useTheme } from 'styled-components/native';
import {
  useAppServices,
  useIdentity,
} from '@root/app/providers/AppServicesProvider';

import { DrawerNavigator } from '@root/components/templates/CustomDrawerNavigator';
import { FeatureGate } from '@root/modules/delivery/presentation/FeatureGate';
import { hideSplash } from '@root/app/splash';

import { CurriculumSubjects } from '@root/pages/CurriculumSubjects';
import { UniversalSubjects } from '@root/pages/UniversalSubjects';
import { SubjectsTakenScreen } from '@root/pages/SubjectsTaken';
import { SubjectDetailPage } from '@root/pages/SubjectDetails';
import { AttendedSubjectPage } from '@root/pages/AttendedSubject';
import { HomePage } from '@root/pages/Home';
import { LoginPage } from '@root/pages/Login';
import { MessageBoard } from '@root/pages/MessageBoard';
import { AboutPage } from '@root/pages/About';
import { ScheduleCreationPage } from '@root/pages/ScheduleSimulator';
import { MyProgressPage } from '@root/pages/MyProgress';
import { GraduationPlanPage } from '@root/pages/GraduationPlan';
import { LoadingPage } from './pages/Loading';
import { CampusMapPage } from './pages/CampusMap/CampusMapPage';
import { DocumentsPage } from '@root/pages/Documents';
import { CampusUpdates } from '@features/CampusNow/CampusUpdates';
import { NotificationsPage } from '@root/pages/Notifications';
import { CompanionPage } from '@root/pages/Companion';
import { CampusNowPage } from '@root/pages/CampusNow';
import { MyIdeasPage } from '@root/pages/MyIdeas';
import type { NoticeCampus } from '@root/modules/campus-now/domain/campusNow';
import { showsAccount } from '@root/modules/identity/domain/identityState';

export type RootDrawerParamList = {
  Login: undefined;

  /** `focus`: o atalho "Notas" abre o Início no quadro de notas. */
  Início: { focus?: 'grades' } | undefined;
  /**
   * Uma disciplina em curso, aberta pela aula no Início. Quem volta para ela
   * navega sem nada e com `merge`: continua na mesma.
   */
  Disciplina: { subjectId: string } | undefined;
  /**
   * `location`: o local de uma aula, e `subjectId`, a disciplina, que diz o
   * campus quando o local não diz. `place`: um lugar do atlas do Maracanã (o
   * ponto de encontro da Companhia agora). Sem nada, o campus do aluno.
   * `sourceRoute`: aberto pela tela da disciplina, com a seta de voltar.
   */
  Mapa:
    | {
        location?: string;
        subjectId?: string;
        place?: string;
        sourceRoute?: keyof RootDrawerParamList;
      }
    | undefined;
  /** `callId` abre uma participação de volta guardada pela versão anterior. */
  'Companhia agora': { callId?: string } | undefined;
  /**
   * `report`: abre a folha de avisar (o "Avisar" do Início). `campus`: abre
   * nos avisos dele; sem isso, nos do campus da pessoa.
   */
  'Agora no campus':
    | {
        report?: boolean;
        noticeId?: string;
        view?: 'alerts' | 'wait';
        campus?: NoticeCampus;
      }
    | undefined;
  /** `subjectId`: a tela da disciplina abre direto na conversa da turma. */
  'Mural de Mensagens':
    { subjectId?: string; sourceRoute?: keyof RootDrawerParamList } | undefined;
  'Disciplinas Realizadas': undefined;
  'Disciplinas do Currículo': undefined;
  'Disciplinas Universais': undefined;
  'Pesquisa de Disciplinas':
    { subjectId?: string; sourceRoute?: keyof RootDrawerParamList } | undefined;
  'Pesquisa de Professores': undefined;
  'Gerador de Grade': undefined;
  'Meu Progresso': undefined;
  /** `sourceRoute`: aberto pelo cartão do Meu Progresso, com a seta de voltar. */
  'Plano até a formatura':
    { sourceRoute?: keyof RootDrawerParamList } | undefined;
  'Emissão de Documentos': undefined;
  Notificações: undefined;
  Sobre: undefined;
  /** Aberta pelo Sobre (e pela confirmação de "Sugerir uma ideia"). */
  'Minhas sugestões': undefined;

  Loading: undefined;
};

const Drawer = createDrawerNavigator<RootDrawerParamList>();

const renderDrawerContent = (props: DrawerContentComponentProps) => (
  <DrawerNavigator {...props} />
);

// recursos desativados pelo aviso remoto viram um estado de indisponível; o
// primeiro layout de tela tira o splash nativo (a tela já está desenhada)
const renderScreenLayout = ({
  route,
  children,
}: {
  route: { name: string };
  children: React.ReactElement;
}) => (
  <View style={styles.screen} onLayout={hideSplash}>
    <FeatureGate routeName={route.name}>{children}</FeatureGate>
  </View>
);

export const MainRoutes = () => {
  const theme = useTheme();
  const { account, status } = useIdentity();
  // os avisos dependem do módulo nativo (Android e iOS; ausente no Jest)
  const services = useAppServices();
  const notificationsSupported =
    services.notifications.settings.getSnapshot().supported;
  // a Companhia agora e o mural dependem da sessão de aluno (a Play no
  // Android, o App Attest no iPhone) e do cofre; sem eles, nem aparecem
  const companionSupported = services.companion.supported;
  const studentSupported = services.studentSession.supported;
  const campusSupported = services.campusNow.supported;
  const ideasSupported = services.ideas.supported;
  // a conta salva aparece antes do login da abertura terminar
  const showLoading = status === 'restoring' && !account;
  const isSignedIn = showsAccount({ status, account });

  return (
    <>
      {isSignedIn && campusSupported ? (
        <CampusUpdates key={account?.scope} />
      ) : null}
      <Drawer.Navigator
        drawerContent={renderDrawerContent}
        screenLayout={renderScreenLayout}
        initialRouteName={
          showLoading ? 'Loading' : isSignedIn ? 'Início' : 'Login'
        }
        screenOptions={{
          headerShown: false,
          drawerType: 'back',
          drawerStyle: {
            width: theme.layout.drawerWidth,
            backgroundColor: theme.colors.brand,
          },
          overlayColor: 'transparent',
          swipeEnabled: isSignedIn,
        }}
      >
        {showLoading && (
          <Drawer.Group navigationKey="restoring">
            <Drawer.Screen name="Loading" component={LoadingPage} />
          </Drawer.Group>
        )}
        {!showLoading && isSignedIn && (
          <Drawer.Group navigationKey={account!.scope}>
            <Drawer.Screen name="Início" component={HomePage} />
            <Drawer.Screen name="Disciplina" component={AttendedSubjectPage} />
            <Drawer.Screen
              name="Mapa"
              component={CampusMapPage}
              options={{ swipeEnabled: false }}
            />
            {campusSupported ? (
              <Drawer.Screen name="Agora no campus" component={CampusNowPage} />
            ) : null}
            {companionSupported ? (
              <Drawer.Screen name="Companhia agora" component={CompanionPage} />
            ) : null}
            <Drawer.Screen name="Meu Progresso" component={MyProgressPage} />
            <Drawer.Screen
              name="Plano até a formatura"
              component={GraduationPlanPage}
            />
            <Drawer.Screen
              name="Emissão de Documentos"
              component={DocumentsPage}
            />
            <Drawer.Screen
              name="Gerador de Grade"
              component={ScheduleCreationPage}
            />
            {studentSupported ? (
              <Drawer.Screen
                name="Mural de Mensagens"
                component={MessageBoard}
              />
            ) : null}
            <Drawer.Screen
              name="Disciplinas Realizadas"
              component={SubjectsTakenScreen}
            />
            <Drawer.Screen
              name="Disciplinas do Currículo"
              component={CurriculumSubjects}
            />
            <Drawer.Screen
              name="Disciplinas Universais"
              component={UniversalSubjects}
            />
            <Drawer.Screen
              name="Pesquisa de Disciplinas"
              component={SubjectDetailPage}
            />
            {/* <Drawer.Screen
            name="Pesquisa de Professores"
            component={TeacherSearch}
          /> */}
            {notificationsSupported ? (
              <Drawer.Screen
                name="Notificações"
                component={NotificationsPage}
              />
            ) : null}
            <Drawer.Screen name="Sobre" component={AboutPage} />
            {ideasSupported ? (
              <Drawer.Screen name="Minhas sugestões" component={MyIdeasPage} />
            ) : null}
          </Drawer.Group>
        )}
        {!showLoading && !isSignedIn && (
          <Drawer.Group navigationKey="signed-out">
            <Drawer.Screen name="Login" component={LoginPage} />
            <Drawer.Screen
              name="Mapa"
              component={CampusMapPage}
              options={{ swipeEnabled: false }}
            />
          </Drawer.Group>
        )}
      </Drawer.Navigator>
    </>
  );
};

const styles = StyleSheet.create({ screen: { flex: 1 } });
