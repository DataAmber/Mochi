import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_PING_CHANNEL,
  WORKSPACE_GET_STATE_CHANNEL,
  WORKSPACE_SELECT_CHANNEL,
} from '@mochi/contracts';

const mocks = vi.hoisted(() => {
  const order: string[] = [];
  const manager = {
    initialize: vi.fn(async () => {
      order.push('initialize');
      return { status: 'unconfigured' as const };
    }),
    getState: vi.fn(() => ({ status: 'unconfigured' as const })),
    selectWorkspace: vi.fn(async () => ({ status: 'unconfigured' as const })),
    close: vi.fn(async () => {
      order.push('close');
    }),
  };

  return {
    order,
    manager,
    whenReady: vi.fn(async () => undefined),
    getPath: vi.fn(() => '/tmp/mochi-user-data'),
    getAppPath: vi.fn(() => '/tmp/mochi-app'),
    appOn: vi.fn(),
    appQuit: vi.fn(),
    ipcHandle: vi.fn(),
    showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
    browserWindowCreated: vi.fn(() => {
      order.push('window');
    }),
    createWorkspaceManager: vi.fn(() => manager),
  };
});

vi.mock('electron', () => {
  class MockBrowserWindow {
    webContents = {
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      send: vi.fn(),
    };
    on = vi.fn();
    loadFile = vi.fn(async () => undefined);
    loadURL = vi.fn(async () => undefined);

    constructor() {
      mocks.browserWindowCreated();
    }

    static getAllWindows = vi.fn(() => []);
  }

  return {
    app: {
      whenReady: mocks.whenReady,
      getPath: mocks.getPath,
      getAppPath: mocks.getAppPath,
      on: mocks.appOn,
      quit: mocks.appQuit,
    },
    BrowserWindow: MockBrowserWindow,
    dialog: { showOpenDialog: mocks.showOpenDialog },
    ipcMain: { handle: mocks.ipcHandle },
  };
});

vi.mock('./workspace-manager.js', () => ({
  createWorkspaceManager: mocks.createWorkspaceManager,
}));

describe('Electron Workspace lifecycle', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.order.length = 0;
    mocks.whenReady.mockResolvedValue(undefined);
    mocks.manager.initialize.mockImplementation(async () => {
      mocks.order.push('initialize');
      return { status: 'unconfigured' };
    });
    mocks.manager.close.mockImplementation(async () => {
      mocks.order.push('close');
    });
  });

  it('initializes the saved Workspace state before creating the BrowserWindow and registering IPC', async () => {
    await import('./index.js');

    await vi.waitFor(() => {
      expect(mocks.browserWindowCreated).toHaveBeenCalledOnce();
    });

    expect(mocks.order.indexOf('initialize')).toBeLessThan(
      mocks.order.indexOf('window'),
    );
    expect(mocks.ipcHandle).toHaveBeenCalledWith(
      APP_PING_CHANNEL,
      expect.any(Function),
    );
    expect(mocks.ipcHandle).toHaveBeenCalledWith(
      WORKSPACE_GET_STATE_CHANNEL,
      expect.any(Function),
    );
    expect(mocks.ipcHandle).toHaveBeenCalledWith(
      WORKSPACE_SELECT_CHANNEL,
      expect.any(Function),
    );
  });

  it('closes the Workspace manager before allowing application quit', async () => {
    await import('./index.js');

    await vi.waitFor(() => {
      expect(mocks.browserWindowCreated).toHaveBeenCalledOnce();
    });

    const beforeQuit = mocks.appOn.mock.calls.find(
      ([eventName]) => eventName === 'before-quit',
    )?.[1] as ((event: { preventDefault: () => void }) => void) | undefined;
    if (!beforeQuit) throw new Error('The before-quit handler was not registered');

    const event = { preventDefault: vi.fn() };
    beforeQuit(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(mocks.manager.close).toHaveBeenCalledOnce();
      expect(mocks.appQuit).toHaveBeenCalledOnce();
    });
    expect(mocks.order.at(-1)).toBe('close');
  });
});
