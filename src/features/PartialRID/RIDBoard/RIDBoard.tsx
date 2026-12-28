import React, { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from 'styled-components/native';

import {
  Button,
  List,
  ListRow,
  ListSeparator,
  Section,
  StatusLabel,
  Text,
} from '@components/ui';
import { useSheetRequest } from '@hooks/useSheetRequest';
import type {
  PartialRID,
  PartialRidResult,
} from '@root/modules/academics/domain/models';
import {
  groupRid,
  isRidRefusal,
  type RidGroups,
} from '@root/modules/academics/domain/rules/partialRid';

import { OtherClassesSheet } from '../OtherClassesSheet';
import { sharedLength } from '../queueShape';
import {
  demandText,
  isTight,
  missingText,
  plural,
  slackText,
  updatedText,
} from '../ridText';
import { Queue } from './Queue';
import {
  Answer,
  CardAction,
  Cards,
  Details,
  Good,
  RequestCard,
  RowHead,
  RowName,
} from './RIDBoard.styles';

/** Espaço de "RID Parcial" e "Atualizado em 26/12, 14:32" na mesma linha. */
const HEADER_WIDTH = 285;

const keyOf = ({ id, classNumber }: PartialRID) => `${id}/${classNumber}`;

type CardProps = {
  subject: PartialRID;
  shared: number;
  onOtherClass: (subject: PartialRID) => void;
};

/** O nome, a turma e a resposta; embaixo, a fila ou o motivo. */
function RequestAnswer({
  subject,
  answer,
  tone,
  label,
  onOtherClass,
  children,
}: Pick<CardProps, 'subject' | 'onOtherClass'> & {
  answer: string;
  tone: 'bad' | 'ink';
  /** Tudo o que o card diz, para quem ouve a tela. */
  label: string;
  children: React.ReactNode;
}) {
  const { name, classNumber } = subject;
  return (
    <RequestCard>
      <View
        accessible
        accessibilityLabel={`${name}, turma ${classNumber}. ${label}`}
      >
        <Text variant="body" weight="semibold">
          {name}
        </Text>
        <Text variant="meta" tone="muted">{`Turma ${classNumber}`}</Text>
        <Answer variant="display" tone={tone}>
          {answer}
        </Answer>
        {children}
      </View>
      <CardAction>
        <Button
          variant="text"
          size="sm"
          icon="swap_horiz"
          label="Ver outra turma"
          accessibilityLabel={`Ver outra turma de ${name}`}
          onPress={() => onOtherClass(subject)}
        />
      </CardAction>
    </RequestCard>
  );
}

function OutsideCard({
  subject,
  standing,
  shared,
  onOtherClass,
}: CardProps & RidGroups['outside'][number]) {
  const answer = missingText(standing.missing);
  return (
    <RequestAnswer
      subject={subject}
      answer={answer}
      tone="bad"
      label={`${answer}. Você está em ${subject.position}º, com ${demandText(
        subject,
      )}.`}
      onOtherClass={onOtherClass}
    >
      <Queue subject={subject} shared={shared} tone="bad" labelled />
    </RequestAnswer>
  );
}

function UnplacedCard({
  subject,
  onOtherClass,
}: Pick<CardProps, 'subject' | 'onOtherClass'>) {
  const status = subject.status.trim();
  const answer = status || 'Sem posição';
  const reason = `${status ? 'Sem posição na fila. ' : ''}${demandText(
    subject,
  )}.`;
  return (
    <RequestAnswer
      subject={subject}
      answer={answer}
      tone={isRidRefusal(status) ? 'bad' : 'ink'}
      label={`${answer}. ${reason}`}
      onOtherClass={onOtherClass}
    >
      <Text variant="meta" tone="muted">
        {reason}
      </Text>
    </RequestAnswer>
  );
}

/** Dentro das vagas: a posição e a fila; o toque abre a conta. */
function InsideRow({
  subject,
  standing,
  shared,
  showClass,
  divider = true,
  onOpenSubject,
}: RidGroups['inside'][number] & {
  shared: number;
  /** A mesma disciplina pedida em duas turmas: a linha diz qual é. */
  showClass: boolean;
  divider?: boolean;
  onOpenSubject: (subject: PartialRID) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { name, classNumber, position, available } = subject;
  const tight = isTight(standing);
  const group = `Turma ${classNumber}`;
  const account = [`${demandText(subject)}.`, slackText(standing)]
    .filter(Boolean)
    .join(' ');
  return (
    <View>
      <ListRow
        divider={divider && !open}
        title={
          <RowHead>
            <RowName>
              <Text variant="body" weight="medium">
                {name}
              </Text>
              {showClass ? (
                <Text variant="meta" tone="muted">
                  {group}
                </Text>
              ) : null}
            </RowName>
            <Text
              variant="body"
              weight="semibold"
              tone={tight ? 'warn' : 'ink'}
              tabular
            >
              {`${position}º de ${available}`}
            </Text>
          </RowHead>
        }
        onPress={() => setOpen(shown => !shown)}
        accessibilityLabel={`${name}, turma ${classNumber}. Dentro das vagas, em ${position}º de ${available}. ${account}`}
        accessibilityState={{ expanded: open }}
      >
        <Queue
          subject={subject}
          shared={shared}
          tone={tight ? 'warn' : 'accent'}
        />
      </ListRow>
      {open ? (
        <>
          <Details>
            <Text variant="meta" tone="muted">
              {showClass ? account : `${group}. ${account}`}
            </Text>
            <CardAction>
              <Button
                variant="text"
                size="sm"
                label="Ver a disciplina"
                accessibilityLabel={`Ver a disciplina ${name}`}
                onPress={() => onOpenSubject(subject)}
              />
            </CardAction>
          </Details>
          {divider ? <ListSeparator inset={theme.layout.gutter} /> : null}
        </>
      ) : null}
    </View>
  );
}

/**
 * O RID Parcial no período de inscrição responde se o aluno entrou: quem ficou
 * de fora vem primeiro, com quantos lugares faltam e as outras turmas; depois,
 * o que está dentro das vagas, do lugar mais apertado ao mais folgado. Cada
 * turma mostra a fila dela, com o aluno no lugar dele.
 */
export const RIDBoard = React.memo(function RIDBoard({
  data,
}: {
  data: PartialRidResult;
}) {
  const navigation = useNavigation();
  const { width, fontScale } = useWindowDimensions();
  const theme = useTheme();
  const sheet = useSheetRequest<PartialRID>();
  const { subjects, updatedAt } = data;
  const { outside, unplaced, inside } = useMemo(
    () => groupRid(subjects),
    [subjects],
  );
  const shared = useMemo(() => sharedLength(subjects), [subjects]);
  if (!subjects.length) return null;

  const openSubject = ({ id }: PartialRID) =>
    navigation.navigate('Pesquisa de Disciplinas', {
      subjectId: id,
      sourceRoute: 'Início',
    });
  const updated = updatedText(updatedAt);
  const beside = width - theme.layout.gutter * 2 >= HEADER_WIDTH * fontScale;
  const count = plural(inside.length, 'matéria', 'matérias');
  const allInside = inside.length === subjects.length;

  const rows = (
    <List>
      {inside.map(({ subject, standing }) => (
        <InsideRow
          key={keyOf(subject)}
          subject={subject}
          standing={standing}
          shared={shared}
          showClass={subjects.some(
            other => other !== subject && other.id === subject.id,
          )}
          onOpenSubject={openSubject}
        />
      ))}
    </List>
  );

  return (
    <>
      <Section
        title="RID Parcial"
        note={beside ? updated : undefined}
        description={beside ? undefined : updated}
      >
        {allInside ? (
          <>
            <Good>
              <StatusLabel
                tone="good"
                icon="check_circle"
                label={
                  inside.length === 1
                    ? 'Dentro das vagas'
                    : `Dentro das vagas nas ${count}`
                }
                lines={2}
              />
            </Good>
            {rows}
          </>
        ) : (
          <Cards>
            {outside.map(({ subject, standing }) => (
              <OutsideCard
                key={keyOf(subject)}
                subject={subject}
                standing={standing}
                shared={shared}
                onOtherClass={sheet.open}
              />
            ))}
            {unplaced.map(({ subject }) => (
              <UnplacedCard
                key={keyOf(subject)}
                subject={subject}
                onOtherClass={sheet.open}
              />
            ))}
          </Cards>
        )}
      </Section>
      {inside.length && !allInside ? (
        <Section title="Dentro das vagas" note={count}>
          {rows}
        </Section>
      ) : null}
      {sheet.request ? (
        <OtherClassesSheet
          key={sheet.key}
          visible={sheet.visible}
          onClose={sheet.close}
          subject={sheet.request}
          subjects={subjects}
          onOpenSubject={openSubject}
        />
      ) : null}
    </>
  );
});
