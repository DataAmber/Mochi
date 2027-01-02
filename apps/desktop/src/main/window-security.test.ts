import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  contentSecurityPolicyPlugin,
  rendererServerConfig,
} from '../../electron.vite.config.js';
import { createMainWindow } from './index.js';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

type MockBrowserWindow = {
  webContents: {
    on: ReturnType<typeof vi.fn>;
    setWindowOpenHandler: ReturnType<typeof vi.fn>;
  };
  on: ReturnType<typeof vi.fn>;
  loadURL: ReturnType<typeof vi.fn>;
  loadFile: ReturnType<typeof vi.fn>;
};

const electronMocks = vi.hoisted(() => ({
  browserWindow: undefined as MockBrowserWindow | undefined,
  browserWindowOptions: undefined as Record<string, unknown> | undefined,
  appPath: '/mock/mochi',
  whenReady: vi.fn(() => new Promise<void>(() => {})),
  appOn: vi.fn(),
  quit: vi.fn(),
  getAllWindows: vi.fn(() => []),
  loadURL: vi.fn(() => Promise.resolve()),
  loadFile: vi.fn(() => Promise.resolve()),
  ipcHandle: vi.fn(),
}));

vi.mock('electron', () => ({
  app: {
    whenReady: electronMocks.whenReady,
    getAppPath: () => electronMocks.appPath,
    on: electronMocks.appOn,
    quit: electronMocks.quit,
  },
  ipcMain: {
    handle: electronMocks.ipcHandle,
  },
  BrowserWindow: class {
    webContents = {
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
    };
    on = vi.fn();
    loadURL = electronMocks.loadURL;
    loadFile = electronMocks.loadFile;

    constructor(options: Record<string, unknown>) {
      electronMocks.browserWindowOptions = options;
      electronMocks.browserWindow = this;
    }

    static getAllWindows = electronMocks.getAllWindows;
  },
}));

const originalRendererUrl = process.env.ELECTRON_RENDERER_URL;
const originalGuiProfile = process.env.MOCHI_GUI_PROFILE;

beforeEach(() => {
  vi.clearAllMocks();
  electronMocks.browserWindow = undefined;
  electronMocks.browserWindowOptions = undefined;
  electronMocks.loadURL.mockResolvedValue(undefined);
  electronMocks.loadFile.mockResolvedValue(undefined);
  delete process.env.ELECTRON_RENDERER_URL;
  delete process.env.MOCHI_GUI_PROFILE;
});

afterEach(() => {
  if (originalRendererUrl === undefined) {
    delete process.env.ELECTRON_RENDERER_URL;
  } else {
    process.env.ELECTRON_RENDERER_URL = originalRendererUrl;
  }
  if (originalGuiProfile === undefined) {
    delete process.env.MOCHI_GUI_PROFILE;
  } else {
    process.env.MOCHI_GUI_PROFILE = originalGuiProfile;
  }
});

function getWindow(): MockBrowserWindow {
  const window = electronMocks.browserWindow;
  if (!window) {
    throw new Error('createMainWindow did not create a BrowserWindow');
  }
  return window;
}

function transformRendererHtml(html: string, development: boolean): string {
  const context = development ? { server: {} } : {};
  return contentSecurityPolicyPlugin.transformIndexHtml.handler(html, context);
}

describe('desktop window security', () => {
  it('uses a compact portrait window only for the mobile GUI profile', () => {
    process.env.MOCHI_GUI_PROFILE = 'mobile';
    createMainWindow();
    expect(electronMocks.browserWindowOptions).toMatchObject({ width: 440, height: 820 });

    delete process.env.MOCHI_GUI_PROFILE;
    createMainWindow();
    expect(electronMocks.browserWindowOptions).toMatchObject({ width: 1000, height: 700 });
  });

  it('passes explicit security settings and the built Preload path to the application BrowserWindow', () => {
    process.env.ELECTRON_RENDERER_URL = 'http://127.0.0.1:5173/';

    createMainWindow();

    const options = electronMocks.browserWindowOptions;
    expect(options).toMatchObject({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
      },
    });
    const webPreferences = options?.webPreferences as
      | { preload?: string }
      | undefined;
    expect(webPreferences?.preload).toMatch(/[/\\]preload[/\\]index\.cjs$/);
  });

  it('blocks navigation outside the configured local Renderer origin', () => {
    process.env.ELECTRON_RENDERER_URL = 'http://127.0.0.1:5173/';
    createMainWindow();
    const window = getWindow();
    const navigationHandler = window.webContents.on.mock.calls.find(
      ([eventName]) => eventName === 'will-navigate',
    )?.[1];
    if (typeof navigationHandler !== 'function') {
      throw new Error('Main did not register its navigation guard');
    }

    const blockedEvent = { preventDefault: vi.fn() };
    navigationHandler(blockedEvent, 'https://example.com/');
    expect(blockedEvent.preventDefault).toHaveBeenCalledOnce();

    const allowedEvent = { preventDefault: vi.fn() };
    navigationHandler(allowedEvent, 'http://127.0.0.1:5173/next');
    expect(allowedEvent.preventDefault).not.toHaveBeenCalled();
  });

  it('allows only the local Renderer file for packaged navigation', () => {
    createMainWindow();
    const navigationHandler = getWindow().webContents.on.mock.calls.find(
      ([eventName]) => eventName === 'will-navigate',
    )?.[1];
    if (typeof navigationHandler !== 'function') {
      throw new Error('Main did not register its navigation guard');
    }

    const blockedEvent = { preventDefault: vi.fn() };
    navigationHandler(blockedEvent, 'file:///tmp/unexpected.html');
    expect(blockedEvent.preventDefault).toHaveBeenCalledOnce();

    const allowedEvent = { preventDefault: vi.fn() };
    const rendererFilePath = join(electronMocks.appPath, 'out', 'renderer', 'index.html');
    navigationHandler(allowedEvent, pathToFileURL(rendererFilePath).toString());
    expect(allowedEvent.preventDefault).not.toHaveBeenCalled();
  });

  it('denies every unexpected window-open request', () => {
    process.env.ELECTRON_RENDERER_URL = 'http://127.0.0.1:5173/';
    createMainWindow();
    const windowOpenHandler =
      getWindow().webContents.setWindowOpenHandler.mock.calls[0]?.[0];
    if (typeof windowOpenHandler !== 'function') {
      throw new Error('Main did not register its window-open handler');
    }

    expect(windowOpenHandler({ url: 'https://example.com/' })).toEqual({
      action: 'deny',
    });
  });

  it('loads the configured dev URL and the local production HTML file', () => {
    process.env.ELECTRON_RENDERER_URL = 'http://127.0.0.1:5173/';
    createMainWindow();
    expect(electronMocks.loadURL).toHaveBeenCalledWith(
      'http://127.0.0.1:5173/',
    );
    expect(electronMocks.loadFile).not.toHaveBeenCalled();

    delete process.env.ELECTRON_RENDERER_URL;
    createMainWindow();
    expect(electronMocks.loadFile).toHaveBeenCalledWith(
      join(electronMocks.appPath, 'out', 'renderer', 'index.html'),
    );
  });

  it('uses development-only local allowances and a production-only policy', () => {
    const html = '<html><head><!-- mochi-content-security-policy --></head></html>';
    const developmentHtml = transformRendererHtml(html, true);
    const productionHtml = transformRendererHtml(html, false);
    const developmentPolicy =
      rendererServerConfig.headers['Content-Security-Policy'];

    expect(developmentPolicy).toContain('http://127.0.0.1:5173');
    expect(developmentPolicy).toContain('ws://127.0.0.1:5173');
    expect(developmentPolicy).toContain("'unsafe-inline'");
    expect(developmentHtml).not.toContain('Content-Security-Policy');
    expect(productionHtml).toContain("default-src 'self'");
    expect(productionHtml).not.toContain('127.0.0.1');
    expect(productionHtml).not.toContain('unsafe-inline');
    expect(productionHtml).not.toContain('https://');
  });
});
