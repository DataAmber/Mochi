import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent, WebContents } from 'electron';
import { ipcMain } from 'electron';
import type { AppPingResult } from '@mochi/contracts';
import { APP_PING_CHANNEL } from '@mochi/contracts';
import { registerAppPingHandler } from './register-handlers.js';

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
}));

type PingHandler = (event: IpcMainInvokeEvent) => AppPingResult;

const getRegisteredHandler = (): PingHandler => {
  const handler = vi.mocked(ipcMain.handle).mock.calls[0]?.[1];
  if (!handler) {
    throw new Error('The app:ping handler was not registered');
  }
  return handler as unknown as PingHandler;
};

const createEvent = (
  sender: WebContents,
  senderFrame: unknown,
): IpcMainInvokeEvent =>
  ({ sender, senderFrame }) as unknown as IpcMainInvokeEvent;

describe('registerAppPingHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers the shared app:ping channel and returns the valid result for the expected main frame', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    registerAppPingHandler(() => expectedSender);

    expect(ipcMain.handle).toHaveBeenCalledOnce();
    expect(ipcMain.handle).toHaveBeenCalledWith(
      APP_PING_CHANNEL,
      expect.any(Function),
    );
    expect(getRegisteredHandler()(
      createEvent(expectedSender, mainFrame),
    )).toEqual({ ok: true, message: 'pong' });
  });

  it('rejects a sender other than the expected application webContents', () => {
    const expectedSender = { mainFrame: {} } as unknown as WebContents;
    const unexpectedSender = { mainFrame: {} } as unknown as WebContents;
    registerAppPingHandler(() => expectedSender);

    expect(() =>
      getRegisteredHandler()(createEvent(unexpectedSender, unexpectedSender.mainFrame)),
    ).toThrow(/unauthorized IPC sender/i);
  });

  it('rejects a call from a non-main frame', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    registerAppPingHandler(() => expectedSender);

    expect(() =>
      getRegisteredHandler()(createEvent(expectedSender, {})),
    ).toThrow(/main frame/i);
  });

  it('rejects a call when the sender frame is missing', () => {
    const expectedSender = { mainFrame: {} } as unknown as WebContents;
    registerAppPingHandler(() => expectedSender);

    expect(() =>
      getRegisteredHandler()(createEvent(expectedSender, undefined)),
    ).toThrow(/main frame/i);
  });

  it('rejects an invalid internal result through the production schema validation path', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    registerAppPingHandler(
      () => expectedSender,
      () => ({ ok: true, message: 'invalid' }),
    );

    expect(() =>
      getRegisteredHandler()(createEvent(expectedSender, mainFrame)),
    ).toThrow();
  });

  it('rejects calls while no application window is available', () => {
    registerAppPingHandler(() => null);
    const sender = { mainFrame: {} } as unknown as WebContents;

    expect(() =>
      getRegisteredHandler()(createEvent(sender, sender.mainFrame)),
    ).toThrow(/unauthorized IPC sender/i);
  });
});
