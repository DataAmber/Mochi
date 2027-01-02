import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent, WebContents } from 'electron';
import { ipcMain } from 'electron';
import {
  WORKSPACE_GET_STATE_CHANNEL,
  WORKSPACE_SELECT_CHANNEL,
  type WorkspaceState,
} from '@mochi/contracts';
import type { WorkspaceManager } from '../workspace-manager.js';
import { registerWorkspaceHandlers } from './workspace-handlers.js';

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
}));

type Handler = (event: IpcMainInvokeEvent) => unknown;

const getHandler = (channel: string): Handler => {
  const call = vi.mocked(ipcMain.handle).mock.calls.find(
    ([registeredChannel]) => registeredChannel === channel,
  );
  if (!call) throw new Error(`Handler not registered: ${channel}`);
  return call[1] as unknown as Handler;
};

function createEvent(sender: WebContents, senderFrame: unknown): IpcMainInvokeEvent {
  return { sender, senderFrame } as unknown as IpcMainInvokeEvent;
}

describe('registerWorkspaceHandlers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the current validated Workspace state to the authorized main frame', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    const state: WorkspaceState = { status: 'unconfigured' };
    const manager = {
      getState: vi.fn(() => state),
      selectWorkspace: vi.fn(),
    } as unknown as WorkspaceManager;

    registerWorkspaceHandlers(() => expectedSender, manager);

    expect(ipcMain.handle).toHaveBeenCalledWith(
      WORKSPACE_GET_STATE_CHANNEL,
      expect.any(Function),
    );
    expect(getHandler(WORKSPACE_GET_STATE_CHANNEL)(
      createEvent(expectedSender, mainFrame),
    )).toEqual(state);
  });

  it('opens the Workspace picker only for the authorized main frame', async () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    const state: WorkspaceState = { status: 'unconfigured' };
    const manager = {
      getState: vi.fn(() => state),
      selectWorkspace: vi.fn(async () => state),
    } as unknown as WorkspaceManager;

    registerWorkspaceHandlers(() => expectedSender, manager);

    await expect(
      getHandler(WORKSPACE_SELECT_CHANNEL)(
        createEvent(expectedSender, mainFrame),
      ),
    ).resolves.toEqual(state);
    expect(manager.selectWorkspace).toHaveBeenCalledOnce();
  });

  it('rejects unexpected senders and non-main-frame calls', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    const otherSender = { mainFrame: {} } as unknown as WebContents;
    const manager = {
      getState: vi.fn(() => ({ status: 'unconfigured' })),
      selectWorkspace: vi.fn(),
    } as unknown as WorkspaceManager;

    registerWorkspaceHandlers(() => expectedSender, manager);

    expect(() =>
      getHandler(WORKSPACE_GET_STATE_CHANNEL)(
        createEvent(otherSender, otherSender.mainFrame),
      ),
    ).toThrow(/unauthorized IPC sender/i);
    expect(() =>
      getHandler(WORKSPACE_GET_STATE_CHANNEL)(
        createEvent(expectedSender, {}),
      ),
    ).toThrow(/main frame/i);
  });

  it('validates the state returned by the Workspace manager', () => {
    const mainFrame = {};
    const expectedSender = { mainFrame } as unknown as WebContents;
    const manager = {
      getState: vi.fn(() => ({ status: 'ready' })),
      selectWorkspace: vi.fn(),
    } as unknown as WorkspaceManager;

    registerWorkspaceHandlers(() => expectedSender, manager);

    expect(() =>
      getHandler(WORKSPACE_GET_STATE_CHANNEL)(
        createEvent(expectedSender, mainFrame),
      ),
    ).toThrow();
  });
});
