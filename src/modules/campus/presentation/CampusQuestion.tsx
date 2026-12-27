import React, { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import styled from 'styled-components/native';
import { BottomSheet, Button, Text } from '@components/ui';
import { campusOf, type CampusId } from '../domain/campus';
import { CampusList } from './CampusSheet';

const Why = styled(Text)`
  margin-bottom: ${({ theme }) => theme.spacing.sm}px;
`;

const LIST_TITLE = 'Qual é o seu campus?';
const PURPOSE = 'O app usa isso para mostrar só o que é do seu campus.';

type Props = {
  visible: boolean;
  /** O palpite das aulas; `null` abre a lista direto, sem nada marcado. */
  guess: CampusId | null;
  onAnswer: (campus: CampusId) => void;
  /** Fechou sem responder. */
  onSkip: () => void;
  /** A folha terminou de descer. */
  onClosed: () => void;
};

/**
 * "Você estuda em São Gonçalo?", na primeira vez que a grade carrega (e de
 * novo se um período inteiro apontar para outro campus). "Outro campus" troca
 * a pergunta pela lista, na mesma folha.
 */
export function CampusQuestion({
  visible,
  guess,
  onAnswer,
  onSkip,
  onClosed,
}: Props) {
  const [listing, setListing] = useState(false);
  // a folha segue com a mesma pergunta enquanto desce
  const [shown, setShown] = useState(guess);
  if (visible && guess !== shown) setShown(guess);
  const asked = listing ? null : shown;
  return (
    <BottomSheet
      visible={visible}
      onClose={onSkip}
      onClosed={() => {
        setListing(false);
        onClosed();
      }}
      title={asked ? `Você estuda ${campusOf(asked).at}?` : LIST_TITLE}
      footer={
        asked
          ? [
              <Button
                key="other"
                variant="outline"
                label="Outro campus"
                onPress={() => {
                  setListing(true);
                  AccessibilityInfo.announceForAccessibility(LIST_TITLE);
                }}
              />,
              <Button key="yes" label="Sim" onPress={() => onAnswer(asked)} />,
            ]
          : undefined
      }
    >
      {asked ? (
        <Text tone="muted">Vimos pelas suas aulas. {PURPOSE}</Text>
      ) : (
        <>
          {shown ? null : <Why tone="muted">{PURPOSE}</Why>}
          <CampusList value={null} onSelect={onAnswer} />
        </>
      )}
    </BottomSheet>
  );
}
