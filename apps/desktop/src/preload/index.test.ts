import { describe, expect, it, vi } from 'vitest';
import { APP_PING_CHANNEL } from '@mochi/contracts';
import { contextBridge } from 'electron';

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: electronMocks.exposeInMainWorld },
  ipcRenderer: { invoke: electronMocks.invoke },
}));

import './index.js';

describe('Mochi Preload API', () => {
  it('uses the mocked Electron contextBridge in the test module', () => {
    expect(contextBridge.exposeInMainWorld).toBe(electronMocks.exposeInMainWorld);
  });

  it('executes the Preload entry when dynamically imported after mock setup', async () => {
    vi.resetModules();
    electronMocks.exposeInMainWorld.mockClear();

    await import('./index.ts');

    expect(electronMocks.exposeInMainWorld).toHaveBeenCalledOnce();
  });

  it('exposes exactly the narrow mochi.app.ping API', () => {
    expect(electronMocks.exposeInMainWorld).toHaveBeenCalledOnce();
    expect(electronMocks.exposeInMainWorld).toHaveBeenCalledWith(
      'mochi',
      { app: { ping: expect.any(Function) } },
    );
  });

  it('invokes the shared app:ping channel with zero arguments and returns the invocation promise', () => {
    const invocation = Promise.resolve({ ok: true, message: 'pong' });
    electronMocks.invoke.mockReturnValue(invocation);
    const exposedApi = electronMocks.exposeInMainWorld.mock.calls[0]?.[1] as {
      app: { ping: () => Promise<unknown> };
    };

    const result = exposedApi.app.ping();

    expect(electronMocks.invoke).toHaveBeenCalledOnce();
    expect(electronMocks.invoke).toHaveBeenCalledWith(APP_PING_CHANNEL);
    expect(result).toBe(invocation);
  });
});
