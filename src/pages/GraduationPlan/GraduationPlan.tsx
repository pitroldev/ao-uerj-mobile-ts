import React, { useCallback, useState } from 'react';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { DrawerNavigationProp } from '@react-navigation/drawer';

import {
  BlockedState,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FootNote,
  List,
  ListRow,
  Notice,
  OptionList,
  ProgressBar,
  Section,
  Skeleton,
  StatusLabel,
  Tag,
  Text,
} from '@components/ui';
import { ScreenPanel } from '@templates/ScreenPanel';
import { useHeaderBack } from '@templates/Header/headerStore';
import { useBackHandler } from '@hooks/useBackHandler';
import {
  blocksOf,
  isBottleneck,
  MIN_SUBJECTS_PER_PERIOD,
  type PlannedPeriod,
} from '@root/modules/graduation/domain/plan';
import { periodAfter } from '@root/modules/graduation/domain/periods';
import {
  useGraduationPlan,
  type GraduationPlanView,
} from '@root/modules/graduation/presentation/useGraduationPlan';
import type { RootDrawerParamList } from '@root/routes';
import { AppError } from '@root/shared/errors/AppError';
import { useOnlineStatus } from '@root/modules/academics/presentation/useOnlineStatus';
import { usePortalStatus } from '@root/modules/connectivity/presentation/PortalStatusContext';
import { useMomentOnLeave } from '@root/modules/delivery/presentation/positiveMoments';

import { PlanDrawing } from './PlanDrawing';
import { PlanSubjectSheet } from './PlanSubjectSheet';
import {
  blocksText,
  blocksTone,
  chainText,
  plural,
  subjectMeta,
} from './planText';
import {
  Bar,
  Block,
  Centre,
  Foot,
  PeriodCard,
  PeriodList,
  Periods,
  Row,
  RowStart,
  Status,
} from './GraduationPlan.styles';

const COPY = {
  noSynthesis:
    'Sem a Síntese da Formação, o app não sabe o prazo máximo do curso. Os créditos exigidos das eletivas são os que você configurou em Meu Progresso.',
  stopped:
    'A leitura dos pré-requisitos parou: o Aluno Online pediu uma pausa, saiu do ar ou a conexão caiu. O plano usa o que já foi lido.',
  estimate:
    'O plano conta como aprovadas as disciplinas em curso. Não conhece vagas, horários nem a oferta de cada período: a inscrição de verdade pode mudar.',
  privacy:
    'Calculado no aparelho. Os pré-requisitos vêm da Pesquisa de Disciplinas e ficam guardados por versão curricular.',
  done: 'Nada a planejar: as obrigatórias que faltam estão em curso e os créditos de eletivas estão completos.',
  error: 'Não foi possível carregar o currículo e o histórico.',
  late: 'Procure a coordenação do curso antes do fim do prazo: o plano não cabe nos períodos que restam.',
};

/**
 * Plano até a formatura: o curso em um desenho (`PlanDrawing`), onde o aluno
 * escolhe quando se formar, e as disciplinas de cada período que falta. Tocar
 * numa disciplina abre o detalhe, com a opção de adiá-la.
 */
export function GraduationPlanPage() {
  const navigation =
    useNavigation<
      DrawerNavigationProp<RootDrawerParamList, 'Plano até a formatura'>
    >();
  const route =
    useRoute<RouteProp<RootDrawerParamList, 'Plano até a formatura'>>();
  const sourceRoute = route.params?.sourceRoute;
  const goBack = useCallback(() => {
    if (!sourceRoute) return;
    navigation.setParams({ sourceRoute: undefined });
    navigation.navigate(sourceRoute as never);
  }, [navigation, sourceRoute]);
  useHeaderBack(sourceRoute ? goBack : null, 'Voltar para Meu Progresso');
  useBackHandler(goBack, Boolean(sourceRoute));

  const view = useGraduationPlan({ load: true });
  const [selected, setSelected] = useState<string | null>(null);
  // escolher quando formar é um momento bom; conta ao sair do plano
  const chose = useMomentOnLeave();

  let content: React.ReactNode;
  if (view.status === 'loading') content = <PlanSkeleton />;
  else if (view.status === 'error') {
    // o portal bloqueado não é erro: o plano volta quando a UERJ liberar
    content =
      view.error instanceof AppError &&
      view.error.code === 'POSSIBLY_BLOCKED' ? (
        <BlockedState onRetry={view.retrySources} />
      ) : (
        <ErrorState message={COPY.error} onRetry={view.retrySources} />
      );
  } else if (view.status === 'done') {
    content = <EmptyState icon="school" text={COPY.done} />;
  } else if (view.status === 'reading') {
    content = <Reading done={view.catalog.done} total={view.catalog.total} />;
  } else {
    content = <Plan view={view} onSelect={setSelected} onChoose={chose} />;
  }

  return (
    <>
      <ScreenPanel>{content}</ScreenPanel>
      <PlanSubjectSheet
        view={view}
        subjectKey={view.status === 'ready' ? selected : null}
        onSelect={setSelected}
        onClose={() => setSelected(null)}
        onOpenSubject={subjectId => {
          setSelected(null);
          navigation.navigate('Pesquisa de Disciplinas', {
            subjectId,
            sourceRoute: 'Plano até a formatura',
          });
        }}
      />
    </>
  );
}

function PlanSkeleton() {
  return (
    <>
      <Skeleton height={56} />
      <Block>
        <Skeleton height={210} />
      </Block>
      <Block>
        <Skeleton height={200} />
      </Block>
    </>
  );
}

/** A primeira leitura dos pré-requisitos, uma página por disciplina. */
function Reading({ done, total }: { done: number; total: number }) {
  return (
    <Section title="Lendo os pré-requisitos">
      <Card>
        <Row>
          <Text weight="semibold">Pesquisa de Disciplinas</Text>
          <Text variant="meta" tone="muted" tabular>
            {done} de {total}
          </Text>
        </Row>
        <Bar>
          <ProgressBar
            value={total ? done / total : 0}
            accessibilityLabel={`Pré-requisitos lidos: ${done} de ${total}`}
          />
        </Bar>
        <Text variant="meta" tone="muted">
          Só na primeira vez. Depois, o plano abre na hora.
        </Text>
      </Card>
      <Block>
        <Skeleton height={210} />
      </Block>
      <Block>
        <Skeleton height={160} />
      </Block>
    </Section>
  );
}

function Plan({
  view,
  onSelect,
  onChoose,
}: {
  view: GraduationPlanView;
  onSelect: (key: string) => void;
  /** Escolheu outra formatura (dentro do prazo da Síntese). */
  onChoose: () => void;
}) {
  const { plan, label, deadline, catalog, loadOptions, load } = view;
  // ler de novo esquece o que foi lido: sem o portal, ficaria sem nada
  const online = useOnlineStatus();
  const portal = usePortalStatus();
  const canReread = online && !portal.down;
  const names = new Map(view.subjects.map(item => [item.key, item.name]));
  const { chain } = plan.graph;
  // na formatura mais cedo, a cadeia de pré-requisitos diz por que não há antes
  const limited =
    load === loadOptions[0]?.load &&
    chain.length > 1 &&
    plan.periods.length <= chain.length;
  const bottlenecks = view.subjects
    .filter(item => isBottleneck(plan.graph, item.key))
    .sort((a, b) => blocksOf(plan.graph, b.key) - blocksOf(plan.graph, a.key));
  const failed = view.unread.filter(item =>
    catalog.failed.some(id => id === item.id),
  );

  return (
    <>
      <PlanDrawing
        soFar={view.soFar}
        // depois do prazo ninguém se forma: só a mais cedo e a já escolhida
        // continuam no desenho
        options={loadOptions.filter(
          (option, index) =>
            !index ||
            option.load === load ||
            option.slack === null ||
            option.slack >= 0,
        )}
        load={load}
        current={view.current}
        remaining={deadline?.remaining ?? null}
        onChoose={option => {
          if (option.slack === null || option.slack >= 0) onChoose();
          return view.setLoad(option.load);
        }}
      />
      {limited ? (
        <Block>
          <Text variant="meta" tone="muted">
            {chainText(chain.map(key => names.get(key) ?? key))}
          </Text>
        </Block>
      ) : null}

      {deadline && deadline.slack < 0 ? (
        <Block>
          <Notice tone="bad" icon="warning" text={COPY.late} />
        </Block>
      ) : null}
      {deadline ? null : (
        <Block>
          <Notice tone="neutral" icon="info" text={COPY.noSynthesis} />
        </Block>
      )}
      {catalog.stoppedBy ? (
        <Block>
          <Notice
            tone="warn"
            icon="sync_problem"
            text={COPY.stopped}
            onRetry={catalog.retry}
          />
        </Block>
      ) : null}
      {failed.length ? (
        <Block>
          <Notice
            tone="warn"
            icon="warning"
            text={`Não deu para ler os pré-requisitos de ${failed.map(item => item.name).join(', ')}. O plano as trata como livres.`}
            onRetry={catalog.retry}
          />
        </Block>
      ) : null}
      {plan.unplanned.length ? (
        <Block>
          <Notice
            tone="bad"
            icon="error"
            text={`Fora do plano: ${plan.unplanned.map(item => item.name).join(', ')}. Um pré-requisito delas não está entre as disciplinas que faltam.`}
          />
        </Block>
      ) : null}
      {view.postponed.size ? (
        <Block>
          <Notice
            tone="neutral"
            icon="event_upcoming"
            text={`Você adiou ${plural(view.postponed.size, 'disciplina', 'disciplinas')}.`}
            action={{
              label: 'Restaurar o plano',
              onPress: () => {
                void view.reset();
              },
            }}
          />
        </Block>
      ) : null}

      <Periods>
        {plan.periods.map(period => (
          <PeriodBlock
            key={period.index}
            period={period}
            view={view}
            onSelect={onSelect}
          />
        ))}
      </Periods>

      {bottlenecks.length ? (
        <Section
          title="Gargalos"
          description="Disciplinas que travam outras: atrasar uma delas pode atrasar a formatura."
        >
          <List>
            {bottlenecks.map(item => {
              const index = plan.periodOf.get(item.key);
              const blocks = blocksOf(plan.graph, item.key);
              return (
                <ListRow
                  key={item.key}
                  title={item.name}
                  facts={
                    <StatusLabel
                      tone={blocksTone(blocks)}
                      label={`${blocksText(blocks)}${index === undefined ? '' : ` · no plano em ${label(index)}`}`}
                      lines={2}
                    />
                  }
                  chevron
                  onPress={() => onSelect(item.key)}
                  accessibilityHint="Abre o detalhe da disciplina"
                />
              );
            })}
          </List>
        </Section>
      ) : null}

      <CurrentPeriod view={view} />
      <Foot>
        <FootNote icon="info" text={COPY.estimate} />
        <FootNote icon="lock" text={COPY.privacy} />
        <Button
          variant="text"
          size="sm"
          icon="refresh"
          label="Ler os pré-requisitos de novo"
          accessibilityHint={
            canReread
              ? undefined
              : 'Indisponível sem conexão com o Aluno Online'
          }
          disabled={!canReread}
          onPress={() => {
            void catalog.reload();
          }}
        />
      </Foot>
    </>
  );
}

/**
 * O período de onde o plano parte. Com o calendário atrasado, a matrícula do
 * portal pode estar à frente das aulas: o aluno corrige aqui.
 */
function CurrentPeriod({ view }: { view: GraduationPlanView }) {
  const [open, setOpen] = useState(false);
  const { current, detectedPeriod, periodAdjusted } = view;
  const around = detectedPeriod
    ? [-2, -1, 0, 1, 2].map(offset => periodAfter(detectedPeriod, offset))
    : [];
  const options = [...new Set([...around, current])]
    .filter((period): period is string => period !== null)
    .sort()
    .map(period => ({ value: period, label: period }));

  return (
    <Centre>
      <Button
        variant="text"
        size="sm"
        icon="edit"
        label={`Período em curso: ${current ?? 'não informado'}`}
        accessibilityHint="Troca o período de onde o plano parte"
        disabled={!detectedPeriod && !periodAdjusted}
        onPress={() => setOpen(true)}
      />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Período em curso"
      >
        <Text variant="meta" tone="muted">
          Calendário atrasado? Escolha o período que você está cursando.
        </Text>
        <OptionList
          accessibilityLabel="Período em curso"
          value={periodAdjusted ? current : 'automatic'}
          options={[
            {
              value: 'automatic',
              label: 'Automático',
              description: detectedPeriod
                ? `${detectedPeriod} no Aluno Online`
                : 'O Aluno Online não informou o período.',
            },
            ...options,
          ]}
          onSelect={value => {
            setOpen(false);
            void view.setCurrentPeriod(value === 'automatic' ? null : value);
          }}
        />
      </BottomSheet>
    </Centre>
  );
}

function PeriodBlock({
  period,
  view,
  onSelect,
}: {
  period: PlannedPeriod;
  view: GraduationPlanView;
  onSelect: (key: string) => void;
}) {
  const title = view.label(period.index);
  return (
    <PeriodCard>
      <Card dashed={!period.subjects.length}>
        <Row>
          <RowStart>
            <Text variant="headline" tabular>
              {title}
            </Text>
            {period.index === 0 ? <Tag tone="info" label="Próximo" /> : null}
          </RowStart>
          <Text variant="meta" tone="muted" tabular>
            {plural(period.credits, 'crédito', 'créditos')}
          </Text>
        </Row>
        {period.subjects.length ? (
          <>
            <Status>
              <Text variant="meta" tone="muted" tabular>
                {plural(period.subjects.length, 'disciplina', 'disciplinas')}
                {period.workload ? ` · ${period.workload} h` : ''}
              </Text>
            </Status>
            {period.subjects.length < MIN_SUBJECTS_PER_PERIOD ? (
              <Status>
                <StatusLabel
                  tone="warn"
                  icon="info"
                  label={`Abaixo do mínimo de ${MIN_SUBJECTS_PER_PERIOD} disciplinas da inscrição`}
                  lines={2}
                />
              </Status>
            ) : null}
            <PeriodList bleed={false}>
              {period.subjects.map(item => {
                const blocks = blocksOf(view.plan.graph, item.key);
                return (
                  <ListRow
                    key={item.key}
                    title={item.name}
                    meta={subjectMeta(item)}
                    facts={
                      isBottleneck(view.plan.graph, item.key) ||
                      view.postponed.has(item.key) ? (
                        <Status>
                          {isBottleneck(view.plan.graph, item.key) ? (
                            <StatusLabel
                              tone={blocksTone(blocks)}
                              label={`Gargalo: ${blocksText(blocks).toLowerCase()}`}
                            />
                          ) : null}
                          {view.postponed.has(item.key) ? (
                            <StatusLabel
                              tone="neutral"
                              icon="event_upcoming"
                              label="Adiada por você"
                            />
                          ) : null}
                        </Status>
                      ) : undefined
                    }
                    chevron
                    inset={0}
                    onPress={() => onSelect(item.key)}
                    accessibilityHint="Abre o detalhe da disciplina"
                  />
                );
              })}
            </PeriodList>
          </>
        ) : (
          <Status>
            <Text variant="meta" tone="muted">
              Sem disciplinas: o que sobrou foi adiado ou ainda espera
              pré-requisitos.
            </Text>
          </Status>
        )}
      </Card>
    </PeriodCard>
  );
}
