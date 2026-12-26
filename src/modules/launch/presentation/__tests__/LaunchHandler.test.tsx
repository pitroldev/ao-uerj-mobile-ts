import React from 'react';
import { act, render } from '@testing-library/react-native';

import { academicKeys } from '@root/modules/academics/presentation/queryKeys';
import { createTestQueryClient } from '@root/test-utils/render';
import type { LaunchSource } from '../../application/ports';
import type { LaunchTarget } from '../../domain/launchTarget';
import { LaunchHandler } from '../LaunchHandler';

const mockNavigate = jest.fn();
let mockStatus = 'restoring';
/** Conta salva já lida (na abertura, antes do login no portal). */
let mockSavedAccount = false;
let mockLaunches: LaunchSource | null = null;
const mockQueryClient = createTestQueryClient();
jest.mock('@services/rootNavigation', () => ({
  navigate: (...args: unknown[]) => mockNavigate(...args),
}));
jest.mock('@root/app/providers/AppServicesProvider', () => ({
  useIdentity: () => ({
    status: mockStatus,
    account:
      mockStatus === 'signedIn' ||
      mockStatus === 'refreshing' ||
      (mockStatus === 'restoring' && mockSavedAccount)
        ? { scope: 'account-a', period: '2026.2' }
        : null,
  }),
  useAppServices: () => ({
    launches: mockLaunches,
    queryClient: mockQueryClient,
  }),
}));

function launches(initial: LaunchTarget | null) {
  let listener: ((target: LaunchTarget) => void) | null = null;
  return {
    consume: jest.fn(async () => initial),
    subscribe: jest.fn((next: (target: LaunchTarget) => void) => {
      listener = next;
      return () => {
        listener = null;
      };
    }),
    emit: (target: LaunchTarget) => listener?.(target),
  };
}

beforeEach(() => {
  mockStatus = 'restoring';
  mockSavedAccount = false;
});

it('waits for the account and the navigation before opening the screen', async () => {
  mockLaunches = launches('documents');
  const view = await render(<LaunchHandler ready={false} />);
  await act(async () => undefined);
  expect(mockNavigate).not.toHaveBeenCalled();

  await view.rerender(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).not.toHaveBeenCalled();

  mockStatus = 'signedIn';
  await view.rerender(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith('Emissão de Documentos');
});

it('opens the screen with the saved account before the opening sign-in ends', async () => {
  mockSavedAccount = true;
  mockLaunches = launches('documents');
  await render(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenCalledWith('Emissão de Documentos');
});

it('opens the screen of a later launch with the app open', async () => {
  mockStatus = 'signedIn';
  const source = launches(null);
  mockLaunches = source;
  await render(<LaunchHandler ready />);
  await act(async () => undefined);
  await act(() => source.emit('home'));
  expect(mockNavigate).toHaveBeenCalledWith('Início');
});

it('opens the grades on Início, focused on them', async () => {
  mockStatus = 'signedIn';
  mockLaunches = launches('grades');
  await render(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenCalledWith('Início', { focus: 'grades' });
});

it('opens the subject of a seat alert, to be read again', async () => {
  const key = academicKeys.details('account-a', '2026.2', '1388');
  const other = academicKeys.details('account-a', '2026.2', '10892');
  mockQueryClient.setQueryData(key, { id: 'IME01-01388' });
  mockQueryClient.setQueryData(other, { id: 'IME02-10892' });
  mockLaunches = launches('subject:1388');
  const view = await render(<LaunchHandler ready />);
  await act(async () => undefined);
  // o toque no aviso abre o app: a conta ainda vem
  expect(mockNavigate).not.toHaveBeenCalled();

  mockStatus = 'signedIn';
  await view.rerender(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith('Pesquisa de Disciplinas', {
    subjectId: '1388',
  });
  // a página salva pode ser de antes de a vaga abrir
  expect(mockQueryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(mockQueryClient.getQueryState(other)?.isInvalidated).toBe(false);
  mockQueryClient.clear();
});

it('opens the map without an account, and the rest only after the login', async () => {
  mockStatus = 'signedOut';
  const source = launches('map');
  mockLaunches = source;
  const view = await render(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenCalledWith('Mapa');

  await act(() => source.emit('documents'));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  mockStatus = 'signedIn';
  await view.rerender(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).toHaveBeenLastCalledWith('Emissão de Documentos');
});

it('does nothing without the native module', async () => {
  mockStatus = 'signedIn';
  mockLaunches = null;
  await render(<LaunchHandler ready />);
  await act(async () => undefined);
  expect(mockNavigate).not.toHaveBeenCalled();
});
