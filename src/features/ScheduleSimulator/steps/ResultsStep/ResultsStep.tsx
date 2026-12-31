import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, type ScrollViewInstance } from 'react-native';
import { useFormContext, useWatch } from 'react-hook-form';
import styled, { useTheme } from 'styled-components/native';

import { useBackHandler } from '@hooks/useBackHandler';
import { useStepsContext } from '@hooks/useSteps';
import {
  Button,
  ChipGroup,
  EmptyState,
  ErrorState,
  FilterChip,
  Notice,
  SkeletonList,
  Spinner,
  Text,
  snackbar,
} from '@components/ui';
import { attempt } from '@root/shared/attempt';
import type { CurriculumSubject } from '@root/modules/academics/domain/models';
import { toSvgDataUri } from '@root/modules/academics/presentation/scheduleSvg';
import { useScheduleSharing } from '@root/modules/academics/presentation/useScheduleSharing';
import { useCanInvite } from '@root/modules/delivery/presentation/DeliveryProvider';
import { plannedScheduleCaption } from '@root/modules/delivery/presentation/inviteText';
import {
  assembleGeneration,
  type SubjectAvailability,
} from '@root/modules/planning/domain/availability';
import { leftOutReason } from '@root/modules/planning/domain/leftOut';
import {
  GOALS,
  classKey,
  createGeneratorDraft,
  goalOf,
  type GeneratedClassWithSubject,
  type GeneratedSchedule,
  type GeneratorDraft,
  type Goal,
  type ScheduleCreationParams,
} from '@root/modules/planning/domain/models';
import {
  SubjectShortfall,
  TooManyClasses,
  availableClasses,
  type ShortfallReason,
} from '@root/modules/planning/domain/rules';
import { useGenerateSchedules } from '@root/modules/planning/presentation/useGenerateSchedules';
import {
  useGeneratorRunNote,
  useGeneratorRunStart,
} from '@root/modules/planning/presentation/useGeneratorRun';
import { usePlanningCatalog } from '@root/modules/planning/presentation/usePlanningCatalog';
import { AppError, errorMessage } from '@root/shared/errors/AppError';

import { CriticalityNotice } from '../../criticality/CriticalityNotice';
import { useCriticality } from '../../criticality/context';
import { GeneratorStep, StepIntro } from '../../layout';
import {
  ROUTINE_STEP,
  SUBJECTS_STEP,
  joinPt,
  lowerFirst,
  plural,
} from '../../format';
import { buildPlanImage, roomsOf } from '../../planImage';
import { ClassesSheet, GOAL_COPY, GoalSheet, LimitSheet } from './AdjustSheets';
import { galleryAcronyms } from './miniature';
import { ScheduleGallery } from './ScheduleGallery';
import {
  LeftOutNotice,
  ScheduleTitle,
  ScheduleView,
  type LeftOutItem,
} from './ScheduleView';

type SheetName = 'limit' | 'goal' | 'classes';

/** "Todas" volta para as grades lado a lado. */
const TO_GALLERY = { label: 'Todas', icon: 'grid_view' } as const;

const NO_SUBJECTS: CurriculumSubject[] = [];

/** Dois quadros: o SVG novo já está desenhado quando a captura acontece. */
const nextPaint = () =>
  new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

const Waiting = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  margin: 18px 0px 8px;
`;

const Gallery = styled.View`
  margin-top: 18px;
`;

const Restart = styled.View`
  align-items: center;
  margin-top: 20px;
`;

/** Para onde levar o aluno quando nenhuma disciplina pode entrar. */
const SHORTFALL_FIX: Record<
  ShortfallReason,
  { label: string; step?: number; sheet?: SheetName }
> = {
  ROUTINE: { label: 'Rever horários', step: ROUTINE_STEP },
  SUBJECTS: { label: 'Escolher disciplinas', step: SUBJECTS_STEP },
  SELECTION: { label: 'Rever turmas', sheet: 'classes' },
};

/** O que muda o resultado: dois pedidos com a mesma assinatura dão as mesmas grades. */
const requestSignature = (form: ScheduleCreationParams): string =>
  JSON.stringify([
    form.subjects.map(item => item.id),
    form.selectedClasses.map(classKey),
    form.busy_schedules,
    form.lunch ?? null,
    form.max_subject_amount,
    form.priority,
    form.criticality ?? null,
  ]);

/** Por que uma disciplina escolhida não está na grade que o aluno vê. */
function leftOutText(
  subject: CurriculumSubject,
  state: SubjectAvailability | undefined,
  grade: readonly GeneratedClassWithSubject[],
  params: ScheduleCreationParams,
  removed: ReadonlySet<string>,
): string {
  if (!state || state.status === 'loading') return 'ainda buscando as turmas';
  if (state.status === 'failed') return 'não deu para buscar as turmas';
  if (state.status === 'refused') return lowerFirst(state.reason);
  if (!state.details.classes?.length) return 'sem turmas neste período';
  const reason = leftOutReason({
    subject: state.details,
    grade,
    busy: params.busy_schedules,
    lunch: params.lunch,
    removed,
  });
  switch (reason.kind) {
    case 'ROUTINE': {
      const one = reason.classes === 1;
      if (reason.by === 'LUNCH')
        return one
          ? 'a turma não deixa o almoço que você pediu'
          : 'as turmas não deixam o almoço que você pediu';
      if (reason.by === 'BUSY')
        return one
          ? 'a turma bate com seus horários ocupados'
          : 'as turmas batem com seus horários ocupados';
      return 'as turmas batem com seus horários ocupados ou não deixam o almoço';
    }
    case 'REMOVED':
      return 'você tirou as turmas dela';
    case 'LUNCH':
      return 'tiraria seu horário de almoço';
    case 'LIMIT':
      return `cabe, mas passaria do limite de ${plural(params.max_subject_amount ?? 1, 'disciplina', 'disciplinas')}`;
    case 'CLASH':
      return reason.with.length
        ? `bate com ${joinPt(reason.with)}`
        : 'bate com outra disciplina da grade';
  }
}

/**
 * A rolagem ao abrir uma grade (começa do topo) e ao voltar para todas, que
 * reaparecem onde estavam.
 */
function useGalleryScroll() {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const gallery = useRef(0);
  const returning = useRef(false);
  const jumpTo = (y: number) =>
    scrollRef.current?.scrollTo({ y, animated: false });

  return {
    scrollRef,
    opening: () => {
      gallery.current = offset.current;
      returning.current = false;
      jumpTo(0);
    },
    closing: () => {
      returning.current = true;
    },
    scrollProps: {
      scrollEventThrottle: 16,
      onScroll: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
        offset.current = event.nativeEvent.contentOffset.y;
      },
      // só dá para rolar até lá com as grades de volta na tela
      onContentSizeChange: () => {
        if (!returning.current) return;
        returning.current = false;
        jumpTo(gallery.current);
      },
    },
  };
}

/**
 * Passo 3: as grades. Chegar aqui já gera, e cada ajuste (limite de
 * disciplinas, o que importa, turmas) gera de novo ao fechar a folha. As
 * grades que empatam aparecem lado a lado, e o toque abre uma; a única abre
 * sozinha. A que deixa disciplinas de fora diz quais e por quê.
 */
export const ResultsStep = () => {
  const theme = useTheme();
  // a grade aberta vale só para o resultado em que foi aberta
  const [picked, setPicked] = useState<{ run: string; index: number } | null>(
    null,
  );
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const scroll = useGalleryScroll();

  const { setStep, prevStep } = useStepsContext();
  const { control, reset, setValue, getValues } =
    useFormContext<GeneratorDraft>();
  const draft = useWatch({ control }) as GeneratorDraft;
  const selectedSubjects = draft.selectedSubjects ?? NO_SUBJECTS;

  const catalog = usePlanningCatalog(selectedSubjects);
  const generation = useGenerateSchedules();
  const criticality = useCriticality();
  const startRun = useGeneratorRunStart();
  const note = useGeneratorRunNote();
  const { share, exporting, SvgRenderer } = useScheduleSharing();
  // numa loja, a imagem diz onde baixar e a legenda leva o link
  const store = useCanInvite();
  const [planSvg, setPlanSvg] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);

  const params = assembleGeneration({
    draft,
    availability: catalog.availability,
    history: catalog.history.data ?? [],
    curriculum: catalog.curriculum.data,
  });
  // "Adiantar o curso" soma quantas obrigatórias cada disciplina trava
  const counts = draft.priority.includes('CRITICAL_FIRST')
    ? criticality.criticalityFor(
        params.subjects.flatMap(item => (item.id ? [item.id] : [])),
      )
    : undefined;
  const request = counts ? { ...params, criticality: counts } : params;
  const signature = requestSignature(request);
  const settled = catalog.loading === 0;
  // o pedido que o gerador recebeu por último é o de agora
  const fresh =
    generation.variables !== undefined &&
    requestSignature(generation.variables) === signature;

  const generate = () => generation.mutate(request);
  const generateIfChanged = useEffectEvent(() => {
    if (!fresh) generate();
  });
  // gera ao chegar e a cada mudança, com as turmas lidas e as folhas fechadas
  useEffect(() => {
    if (settled && sheet === null) generateIfChanged();
  }, [settled, sheet, signature]);

  const { error } = generation;
  const generated = fresh && generation.isSuccess ? generation.data : undefined;
  const loading = !settled || (!fresh && !error) || generation.isPending;

  // o resultado, para o relato da tela: quantas grades e a maior delas
  useEffect(() => {
    if (generated) {
      note({
        outcome: generated.length ? 'SCHEDULES' : 'EMPTY',
        schedules: generated.length,
        largestSchedule: Math.max(
          0,
          ...generated.map(item => item.schedule.length),
        ),
      });
    } else if (error) {
      note({
        outcome:
          error instanceof SubjectShortfall
            ? `SHORTFALL_${error.reason}`
            : error instanceof TooManyClasses
              ? 'TOO_MANY_CLASSES'
              : error instanceof AppError
                ? error.code
                : 'UNEXPECTED',
      });
    }
  }, [note, generated, error]);

  const handleReset = () => {
    startRun();
    reset(createGeneratorDraft());
    setStep(SUBJECTS_STEP);
  };

  const removed = new Set(draft.removedClasses ?? []);
  const toggleClass = (key: string) => {
    const current = getValues('removedClasses') ?? [];
    setValue(
      'removedClasses',
      current.includes(key)
        ? current.filter(item => item !== key)
        : [...current, key],
    );
  };
  const usableClasses = availableClasses(
    params.subjects,
    params.busy_schedules,
    params.lunch,
  ).length;

  const goal = goalOf(draft.priority ?? []);
  const limit = params.max_subject_amount ?? 1;
  const canEnter = params.subjects.length;

  // só as grades com o máximo de disciplinas que coube: as menores são a
  // mesma grade sem uma disciplina (quem quer menos usa o limite)
  const best = Math.max(
    0,
    ...(generated ?? []).map(item => item.schedule.length),
  );
  const schedules = (generated ?? []).filter(
    item => item.schedule.length === best,
  );
  const many = schedules.length > 1;
  const opened =
    many && picked?.run === signature && picked.index < schedules.length
      ? picked.index
      : null;
  // a grade à vista: a aberta ou a única
  const shown = many ? opened : 0;
  const current = loading || shown === null ? undefined : schedules[shown];
  const acronyms = galleryAcronyms(schedules);

  const open = (index: number) => {
    if (opened === null) scroll.opening();
    const last = schedules.length;
    setPicked({ run: signature, index: (index + last) % last });
  };
  const showAll = () => {
    scroll.closing();
    setPicked(null);
  };
  useBackHandler(showAll, opened !== null);

  /** As escolhidas que não estão em nenhuma destas grades. */
  const leftOutOf = (options: readonly GeneratedSchedule[]): LeftOutItem[] => {
    const placed = new Set(
      options.flatMap(item => item.schedule.map(entry => entry.subject_id)),
    );
    return selectedSubjects
      .filter(subject => !placed.has(subject.id))
      .map(subject => {
        const reasons = new Set(
          options.map(item =>
            leftOutText(
              subject,
              catalog.availability.get(subject.id),
              item.schedule,
              params,
              removed,
            ),
          ),
        );
        const [reason] = reasons;
        return {
          subject,
          text: reasons.size === 1 ? reason : 'não coube junto com as outras',
        };
      });
  };

  const shortfall = error instanceof SubjectShortfall ? error : null;
  const tooMany = error instanceof TooManyClasses ? error : null;
  const fix = shortfall ? SHORTFALL_FIX[shortfall.reason] : null;

  const title = loading
    ? settled
      ? 'Montando suas grades…'
      : 'Buscando as turmas…'
    : error
      ? 'Não deu para montar a grade'
      : schedules.length
        ? many
          ? 'Suas grades'
          : 'Sua grade'
        : 'Nenhuma grade com essas escolhas';

  // a imagem é a da grade à vista, desenhada no toque: o `SvgRenderer` a
  // pinta fora da tela e, dois quadros depois, a captura já pega o desenho
  const handleShare = async (chosen: GeneratedSchedule) => {
    if (preparing) return;
    setPreparing(true);
    const svg = buildPlanImage(chosen.schedule, {
      rooms: roomsOf(params.subjects),
      credits: chosen.total_credits,
      store,
    });
    setPlanSvg(svg);
    await nextPaint();
    setPreparing(false);
    await attempt(
      () =>
        share(toSvgDataUri(svg), store ? plannedScheduleCaption() : undefined),
      () =>
        snackbar.error(
          'Não foi possível compartilhar a grade.',
          'Tente novamente.',
        ),
    );
  };

  return (
    <GeneratorStep
      scrollRef={scroll.scrollRef}
      scrollProps={scroll.scrollProps}
      footer={{
        ...(opened === null
          ? { onPrev: prevStep }
          : { prev: TO_GALLERY, onPrev: showAll }),
        next: current
          ? {
              label: 'Compartilhar',
              icon: 'share',
              loading: exporting || preparing,
              loadingLabel: 'Preparando…',
              onPress: () => {
                void handleShare(current);
              },
            }
          : undefined,
      }}
    >
      {opened === null ? (
        <StepIntro live title={title} />
      ) : (
        <ScheduleTitle
          title={`Grade ${opened + 1}`}
          onPrevious={() => open(opened - 1)}
          onNext={() => open(opened + 1)}
        />
      )}

      {settled && opened === null ? (
        <ChipGroup
          layout="scroll"
          accessibilityLabel="Ajustes da grade"
          style={styles.adjust}
        >
          <FilterChip
            menu
            label={`Até ${plural(limit, 'disciplina', 'disciplinas')}`}
            accessibilityLabel={`Limite: até ${plural(limit, 'disciplina', 'disciplinas')}. Mudar`}
            disabled={canEnter < 2}
            onPress={() => setSheet('limit')}
          />
          <FilterChip
            menu
            label={goal ? GOAL_COPY[goal].chip : 'O que importa'}
            accessibilityLabel={`O que mais importa: ${goal ? GOAL_COPY[goal].label : 'não escolhido'}. Mudar`}
            onPress={() => setSheet('goal')}
          />
          <FilterChip
            menu
            label={plural(params.selectedClasses.length, 'turma', 'turmas')}
            accessibilityLabel={`${plural(params.selectedClasses.length, 'turma', 'turmas')} de ${usableClasses}. Escolher turmas`}
            disabled={usableClasses === 0}
            onPress={() => setSheet('classes')}
          />
        </ChipGroup>
      ) : null}

      {/* "Adiantar o curso" com os pré-requisitos ainda por ler */}
      {opened === null ? (
        <CriticalityNotice summary style={styles.notice} />
      ) : null}

      {catalog.failed && opened === null ? (
        <Notice
          tone="warn"
          icon="sync_problem"
          text={`Não deu para buscar as turmas de ${plural(catalog.failed, 'disciplina', 'disciplinas')}. As grades saem sem ${catalog.failed === 1 ? 'ela' : 'elas'}.`}
          onRetry={catalog.retry}
          style={styles.notice}
        />
      ) : null}

      {loading ? (
        <>
          <Waiting accessibilityRole="progressbar" accessible>
            <Spinner size={theme.sizes.icon.xl} />
            <Text tone="muted">
              {settled
                ? 'Combinando turmas e horários…'
                : `Buscando as turmas de ${plural(catalog.loading, 'disciplina', 'disciplinas')}…`}
            </Text>
          </Waiting>
          <SkeletonList count={4} accessibilityLabel="Gerando grades…" />
        </>
      ) : fix ? (
        <EmptyState
          icon="event_busy"
          tone="bad"
          text={shortfall?.message ?? ''}
          action={{
            label: fix.label,
            icon: fix.sheet ? 'groups' : 'arrow_back',
            onPress: () =>
              fix.sheet ? setSheet(fix.sheet) : setStep(fix.step ?? 0),
          }}
        />
      ) : tooMany ? (
        <EmptyState
          icon="groups"
          tone="bad"
          text={tooMany.message}
          action={{
            label: 'Escolher turmas',
            icon: 'groups',
            onPress: () => setSheet('classes'),
          }}
        />
      ) : error ? (
        <ErrorState
          message={`${
            error instanceof AppError && error.code === 'INVALID_INPUT'
              ? error.message
              : errorMessage(error)
          } Toque aqui para tentar novamente.`}
          onRetry={generate}
        />
      ) : !schedules.length ? (
        <EmptyState
          icon="event_busy"
          text="Nenhuma combinação coube. Libere horários ou troque disciplinas."
          action={{
            label: 'Rever horários',
            icon: 'arrow_back',
            onPress: () => setStep(ROUTINE_STEP),
          }}
        />
      ) : null}

      {current ? (
        <ScheduleView
          schedule={current}
          acronyms={acronyms}
          leftOut={leftOutOf([current])}
        />
      ) : !loading && many ? (
        <>
          <LeftOutNotice items={leftOutOf(schedules)} />
          <Gallery>
            <ScheduleGallery
              schedules={schedules}
              acronyms={acronyms}
              onOpen={open}
            />
          </Gallery>
        </>
      ) : null}

      {settled && opened === null ? (
        <Restart>
          <Button
            variant="text"
            size="sm"
            icon="restart_alt"
            label="Começar de novo"
            onPress={handleReset}
          />
        </Restart>
      ) : null}

      {planSvg ? <SvgRenderer svgString={planSvg} /> : null}

      <LimitSheet
        visible={sheet === 'limit'}
        onClose={() => setSheet(null)}
        value={limit}
        max={Math.max(1, canEnter)}
        onApply={value => setValue('maxSubjects', value)}
      />
      <GoalSheet
        visible={sheet === 'goal'}
        onClose={() => setSheet(null)}
        value={goal}
        onSelect={(choice: Goal) => setValue('priority', [...GOALS[choice]])}
      />
      <ClassesSheet
        visible={sheet === 'classes'}
        onClose={() => setSheet(null)}
        subjects={params.subjects}
        busy={params.busy_schedules}
        lunch={params.lunch ?? null}
        removed={removed}
        onToggle={toggleClass}
      />
    </GeneratorStep>
  );
};

const styles = StyleSheet.create({
  adjust: { marginTop: 14 },
  notice: { marginTop: 16 },
});
