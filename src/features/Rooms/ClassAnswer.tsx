import React from 'react';
import { useTheme } from 'styled-components/native';

import { Button, Icon, Text, type IconName } from '@components/ui';
import type { ClassRooms } from '@root/modules/rooms/domain/rooms';
import {
  colleaguesText,
  optionText,
} from '@root/modules/rooms/presentation/roomText';
import type { RoomControls } from '@root/modules/rooms/presentation/useRooms';

import {
  Box,
  Half,
  Halves,
  Line,
  LineText,
  Option,
  OptionRoom,
} from './ClassRoom.styles';

/** Mais respostas que isso não ajudam a escolher. */
const MAX_OPTIONS = 3;

/** A sala veio de um colega só, e o app pergunta se é isso. */
export const asksOne = ({ from, others, split }: ClassRooms): boolean =>
  from === 'class' && others === 1 && !split.length;

/**
 * O que a turma diz da sala, dentro do card da aula: a pergunta para quem
 * ainda não respondeu, ou quantos colegas já confirmaram.
 */
export function ClassAnswer({
  rooms,
  subjectId,
  controls,
}: {
  rooms: ClassRooms;
  subjectId: string;
  controls: RoomControls;
}) {
  const theme = useTheme();
  const { from, note, others, split } = rooms;

  if (split.length) {
    const options = split.slice(0, MAX_OPTIONS);
    return (
      <Box>
        <Said icon="group" text="A turma se dividiu. Qual é a certa?" />
        {options.map(option => {
          const text = optionText(option, options, subjectId);
          const count = colleaguesText(option.others);
          return (
            <Option
              key={text}
              accessibilityRole="button"
              accessibilityLabel={`${text}, ${count}`}
              onPress={() => controls.agree(rooms, option)}
              style={({ pressed }) =>
                pressed && { backgroundColor: theme.colors.accentSoft }
              }
            >
              <OptionRoom variant="buttonSmall" tone="accent">
                {text}
              </OptionRoom>
              <Text variant="meta" tone="muted">
                {count}
              </Text>
            </Option>
          );
        })}
      </Box>
    );
  }
  if (asksOne(rooms))
    return (
      <Box>
        <Said icon="group" text="Um colega da turma anotou. É isso?" />
        <Halves>
          <Half>
            <Button
              variant="outline"
              size="sm"
              label="É isso"
              accessibilityLabel="É isso: confirmar a sala"
              block
              onPress={() => controls.agree(rooms, rooms)}
            />
          </Half>
          <Half>
            <Button
              variant="outline"
              size="sm"
              label="Corrigir"
              accessibilityLabel="Corrigir a sala"
              block
              onPress={() => controls.edit({ task: 'correct', subjectId })}
            />
          </Half>
        </Halves>
      </Box>
    );
  if (from === 'class')
    return (
      <Box>
        <Said
          icon="verified"
          text={`${colleaguesText(others)} confirmaram`}
          good
        />
      </Box>
    );
  return from === 'mine' && note?.origin === 'confirmed' ? (
    <Box>
      <Said icon="verified" text="Você confirmou" good />
    </Box>
  ) : null;
}

function Said({
  icon,
  text,
  good = false,
}: {
  icon: IconName;
  text: string;
  /** A turma concorda; senão, é uma pergunta. */
  good?: boolean;
}) {
  const theme = useTheme();
  return (
    <Line>
      <Icon
        name={icon}
        size={theme.sizes.icon.md}
        color={good ? theme.status.good.ink : theme.colors.inkMuted}
      />
      <LineText
        variant="meta"
        weight={good ? 'regular' : 'semibold'}
        tone={good ? 'good' : 'ink'}
      >
        {text}
      </LineText>
    </Line>
  );
}
