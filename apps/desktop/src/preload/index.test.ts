import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_PING_CHANNEL,
  WORKSPACE_GET_STATE_CHANNEL,
  WORKSPACE_SELECT_CHANNEL,
  WORKSPACE_STATE_CHANGED_CHANNEL,
  type WorkspaceState,
} from '@mochi/contracts';

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
}));

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: electronMocks.exposeInMainWorld },
  ipcRenderer: {
    invoke: electronMocks.invoke,
    on: electronMocks.on,
    removeListener: electronMocks.removeListener,
  },
}));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  await import('./index.js');
});

function getExposedApi() {
  return electronMocks.exposeInMainWorld.mock.calls[0]?.[1] as {
    app: { ping: () => Promise<unknown> };
    workspace: {
      getState: () => Promise<WorkspaceState>;
      select: () => Promise<WorkspaceState>;
      onStateChanged: (listener: (state: WorkspaceState) => void) => () => void;
    };
  };
}

describe('Mochi Preload API', () => {
  it('exposes only the narrow app and Workspace APIs', () => {
    expect(electronMocks.exposeInMainWorld).toHaveBeenCalledOnce();
    expect(electronMocks.exposeInMainWorld).toHaveBeenCalledWith(
      'mochi',
      {
        app: { ping: expect.any(Function) },
        workspace: {
          getState: expect.any(Function),
          select: expect.any(Function),
          onStateChanged: expect.any(Function),
        },
      },
    );
  });

  it('keeps app.ping on the shared channel with zero arguments', () => {
    const invocation = Promise.resolve({ ok: true, message: 'pong' });
    electronMocks.invoke.mockReturnValue(invocation);

    const result = getExposedApi().app.ping();

    expect(electronMocks.invoke).toHaveBeenCalledWith(APP_PING_CHANNEL);
    expect(result).toBe(invocation);
  });

  it('gets Workspace state and selects a Workspace without Renderer-supplied paths', async () => {
    const state = { status: 'unconfigured' } as const;
    electronMocks.invoke.mockResolvedValue(state);
    const api = getExposedApi();

    await expect(api.workspace.getState()).resolves.toEqual(state);
    await expect(api.workspace.select()).resolves.toEqual(state);

    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      1,
      WORKSPACE_GET_STATE_CHANNEL,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      2,
      WORKSPACE_SELECT_CHANNEL,
    );
  });

  it('rejects malformed state returned by Workspace invoke operations', async () => {
    electronMocks.invoke.mockResolvedValue({ status: 'ready' });
    const api = getExposedApi();

    await expect(api.workspace.getState()).rejects.toThrow();
    await expect(api.workspace.select()).rejects.toThrow();
  });

  it('validates pushed state updates and returns an unsubscribe callback', () => {
    const listener = vi.fn();
    const api = getExposedApi();
    const unsubscribe = api.workspace.onStateChanged(listener);
    const eventHandler = electronMocks.on.mock.calls.find(
      ([channel]) => channel === WORKSPACE_STATE_CHANGED_CHANNEL,
    )?.[1] as (event: unknown, state: unknown) => void;
    const state: WorkspaceState = { status: 'unconfigured' };

    eventHandler({}, state);
    expect(listener).toHaveBeenCalledWith(state);

    unsubscribe();
    expect(electronMocks.removeListener).toHaveBeenCalledWith(
      WORKSPACE_STATE_CHANGED_CHANNEL,
      eventHandler,
    );
  });

  it('rejects malformed pushed Workspace state', () => {
    const api = getExposedApi();
    const eventHandler = electronMocks.on.mock.calls.find(
      ([channel]) => channel === WORKSPACE_STATE_CHANGED_CHANNEL,
    )?.[1] as (event: unknown, state: unknown) => void;

    expect(() => eventHandler({}, { status: 'ready' })).toThrow();
  });
});
