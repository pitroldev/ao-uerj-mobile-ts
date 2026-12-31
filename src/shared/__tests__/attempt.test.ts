import { attempt } from '../attempt';

it('returns what the action returns, without calling onError', async () => {
  const onError = jest.fn();
  await expect(attempt(async () => 'ok', onError)).resolves.toBe('ok');
  expect(onError).not.toHaveBeenCalled();
});

it('answers with onError when the action rejects', async () => {
  const failure = new Error('sem rede');
  const onError = jest.fn(async () => false);
  await expect(attempt(() => Promise.reject(failure), onError)).resolves.toBe(
    false,
  );
  expect(onError).toHaveBeenCalledWith(failure);
});

it('also catches what the action throws before its promise', async () => {
  const action = (): Promise<string> => {
    throw new Error('antes');
  };
  await expect(attempt(action, () => 'tratado')).resolves.toBe('tratado');
});
