import React from 'react';
import { useWindowDimensions } from 'react-native';
import { useTheme } from 'styled-components/native';

import {
  Button,
  ChipGroup,
  FilterChip,
  Icon,
  IconButton,
  KeepInView,
  Text,
  TextField,
} from '@components/ui';
import {
  bareRoom,
  minutesLabel,
  WEEKDAY_SHORT,
} from '@features/AttendedClassesSchedule/scheduleFormat';
import {
  addRoom,
  canAddRoom,
  changeHours,
  moveRoom,
  removeRoom,
  writeRoom,
  type DayDraft,
  type FieldPosition,
  type SubjectDraft,
} from '@root/modules/rooms/domain/roomDraft';
import { readRoom } from '@root/modules/rooms/domain/roomReading';
import { ROOM_LIMITS } from '@root/modules/rooms/domain/rooms';
import {
  anotherLabel,
  fieldLabel,
  roomHint,
} from '@root/modules/rooms/presentation/roomText';

import {
  ANOTHER_ROOM,
  ChangeTime,
  Choices,
  Day,
  Fill,
  Hint,
  HintText,
  Line,
  REMOVE_ROOM,
  Suggestions,
  Under,
  When,
} from './RoomSheet.styles';

/** Os blocos do Pavilhão João Lyra Filho. */
const BLOCKS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** A letra maior que isso deixaria o campo sem lugar em telas estreitas. */
const MAX_SCALE = 1.5;

type Edit = (days: readonly DayDraft[]) => DayDraft[];

type Props = {
  subject: SubjectDraft;
  /** O campo em uso: mostra os blocos, as horas ou de onde copiar a sala. */
  active: FieldPosition | null;
  canShare: boolean;
  onActivate: (at: FieldPosition | null) => void;
  onEdit: (edit: Edit) => void;
};

const isAt = (at: FieldPosition, other: FieldPosition | null) =>
  other !== null && at.day === other.day && at.field === other.field;

/** As salas de uma disciplina: uma linha por aula, e outra se a sala muda. */
export function SubjectRooms({
  subject,
  active,
  canShare,
  onActivate,
  onEdit,
}: Props) {
  const firstEmpty = subject.days.findIndex(({ fields }) => !fields[0].text);
  return subject.days.flatMap(({ fields }, day) =>
    fields.map((_, field) => {
      const at = { day, field };
      return (
        <RoomLine
          key={`${day}:${field}`}
          subject={subject}
          at={at}
          active={isAt(at, active)}
          example={
            field === 0 && (active ? isAt(at, active) : day === firstEmpty)
          }
          canShare={canShare}
          onActivate={onActivate}
          onEdit={onEdit}
        />
      );
    }),
  );
}

function RoomLine({
  subject,
  at,
  active,
  example,
  canShare,
  onActivate,
  onEdit,
}: {
  subject: SubjectDraft;
  at: FieldPosition;
  active: boolean;
  /** Vazio, o campo diz de onde copiar a sala. */
  example: boolean;
  canShare: boolean;
  onActivate: (at: FieldPosition | null) => void;
  onEdit: (edit: Edit) => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const day = subject.days[at.day];
  const field = day.fields[at.field];
  const { day: meeting, officialRooms } = day.rooms;
  // duas salas do Aluno Online sem o dia: cada uma é de um dia, sem copiar
  const undated = officialRooms.length > 1;
  const reading = readRoom(field.text, subject.id);
  const hint = roomHint(reading, subject.days, at, {
    subjectId: subject.id,
    example: example && !undated,
    canShare,
  });
  const more = at.field > 0;
  const another =
    at.field === day.fields.length - 1 &&
    canAddRoom(day) &&
    (reading.kind === 'known' || reading.kind === 'written');
  const label = fieldLabel(meeting, at.field);

  const write = (text: string) =>
    onEdit(days => writeRoom(days, at, text, { alone: undated }));

  return (
    <KeepInView active={active}>
      <Line $more={more}>
        <When $fontScale={Math.min(fontScale || 1, MAX_SCALE)}>
          {more ? (
            <ChangeTime
              accessibilityRole="button"
              accessibilityLabel={
                field.from === 'or'
                  ? 'Uma sala ou outra. Trocar'
                  : `A partir das ${minutesLabel(field.from)}. Trocar`
              }
              accessibilityState={{ expanded: active }}
              onPress={() => onActivate(active ? null : at)}
            >
              <Text
                variant="buttonSmall"
                tone="accent"
                tabular
                maxFontSizeMultiplier={MAX_SCALE}
              >
                {field.from === 'or' ? 'ou' : minutesLabel(field.from)}
              </Text>
              <Icon
                name={active ? 'expand_less' : 'expand_more'}
                size={theme.sizes.icon.md}
                color={theme.colors.accent}
              />
            </ChangeTime>
          ) : (
            <>
              <Day
                variant="body"
                weight="semibold"
                maxFontSizeMultiplier={MAX_SCALE}
              >
                {WEEKDAY_SHORT[meeting.day % 7]}
              </Day>
              <Text
                variant="meta"
                tone="muted"
                tabular
                maxFontSizeMultiplier={MAX_SCALE}
              >
                {minutesLabel(meeting.start)}
              </Text>
            </>
          )}
        </When>
        <Fill>
          <TextField
            value={field.text}
            onChangeText={write}
            onFocus={() => onActivate(at)}
            // só ao aparecer: a disciplina que se abre e a sala que se soma
            autoFocus={active}
            placeholder="Sala"
            accessibilityLabel={label}
            // a cópia só fica vermelha: o que está errado já está no dia dela
            error={
              reading.kind === 'invalid' &&
              (field.copyOf === null ? reading.message : true)
            }
            maxLength={ROOM_LIMITS.room}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            trailing={
              more ? (
                <IconButton
                  icon="close"
                  iconSize={theme.sizes.icon.lg}
                  accessibilityLabel="Tirar esta sala"
                  style={REMOVE_ROOM}
                  onPress={() => {
                    onActivate(null);
                    onEdit(days => removeRoom(days, at));
                  }}
                />
              ) : undefined
            }
          />
          {hint || another ? (
            <Under>
              {hint ? (
                <Hint accessibilityLiveRegion="polite">
                  {hint.good ? (
                    <Icon
                      name="check"
                      size={theme.sizes.icon.sm}
                      color={theme.status.good.ink}
                    />
                  ) : null}
                  <HintText variant="meta" tone={hint.good ? 'good' : 'muted'}>
                    {hint.text}
                  </HintText>
                </Hint>
              ) : null}
              {another ? (
                <Button
                  variant="text"
                  size="xs"
                  icon="add"
                  label="Outra sala"
                  accessibilityLabel={anotherLabel(meeting)}
                  onPress={() => {
                    onEdit(days => addRoom(days, at.day));
                    onActivate({ day: at.day, field: at.field + 1 });
                  }}
                  style={ANOTHER_ROOM}
                />
              ) : null}
            </Under>
          ) : null}
          {undated && reading.kind === 'empty' ? (
            <Suggestions>
              <ChipGroup accessibilityLabel="Salas do Aluno Online">
                {officialRooms.map(bareRoom).map(room => (
                  <FilterChip
                    key={room}
                    label={room}
                    accessibilityLabel={`${label}: ${room}`}
                    onPress={() => write(room)}
                  />
                ))}
              </ChipGroup>
            </Suggestions>
          ) : null}
        </Fill>
      </Line>
      {active && reading.kind === 'block' && field.copyOf === null ? (
        <Choices>
          <ChipGroup accessibilityLabel="Bloco">
            {BLOCKS.map(block => (
              <FilterChip
                key={block}
                label={block}
                accessibilityLabel={`Bloco ${block}`}
                onPress={() => write(`${field.text.trim()} ${block}`)}
              />
            ))}
          </ChipGroup>
        </Choices>
      ) : null}
      {active && more ? (
        <Choices>
          <ChipGroup accessibilityLabel="Quando muda de sala">
            {[...changeHours(day, at.field), 'or' as const].map(from => (
              <FilterChip
                key={from}
                label={from === 'or' ? 'Varia' : minutesLabel(from)}
                accessibilityLabel={
                  from === 'or'
                    ? 'Varia, sem hora certa'
                    : `Muda às ${minutesLabel(from)}`
                }
                selected={field.from === from}
                onPress={() => onEdit(days => moveRoom(days, at, from))}
              />
            ))}
          </ChipGroup>
        </Choices>
      ) : null}
    </KeepInView>
  );
}
