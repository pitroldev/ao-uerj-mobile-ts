import { renderHook } from '@testing-library/react-native';

import { useSheetExit } from '../useSheetExit';

describe('leaving a sheet', () => {
  const setup = async () => {
    const onClose = jest.fn();
    const hook = await renderHook(
      ({ visible }: { visible: boolean }) => useSheetExit(visible, onClose),
      { initialProps: { visible: true } },
    );
    return { onClose, ...hook };
  };

  it('goes on only after the sheet has gone down', async () => {
    const { result, onClose } = await setup();
    const after = jest.fn();
    const left = result.current.leave().then(after);
    expect(onClose).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(after).not.toHaveBeenCalled();
    result.current.onClosed();
    await left;
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('does only the last thing asked for', async () => {
    const { result } = await setup();
    const first = jest.fn();
    const last = jest.fn();
    void result.current.leave().then(first);
    const left = result.current.leave().then(last);
    result.current.onClosed();
    await left;
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a sheet the student already closed', async () => {
    const { result, onClose } = await setup();
    result.current.onClosed();
    await expect(result.current.leave()).resolves.toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('waits again when the same sheet comes back', async () => {
    const { result, rerender, onClose } = await setup();
    result.current.onClosed();
    await rerender({ visible: false });
    await rerender({ visible: true });
    const left = result.current.leave();
    expect(onClose).toHaveBeenCalledTimes(1);
    result.current.onClosed();
    await expect(left).resolves.toBeUndefined();
  });
});
