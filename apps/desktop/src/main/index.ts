import { app, BrowserWindow, dialog } from 'electron';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WORKSPACE_STATE_CHANGED_CHANNEL } from '@mochi/contracts';
import { registerAppPingHandler } from './ipc/register-handlers.js';
import { registerWorkspaceHandlers } from './ipc/workspace-handlers.js';
import { createWorkspaceManager } from './workspace-manager.js';
import type { WorkspaceManager } from './workspace-manager.js';

const developmentRendererOrigin = 'http://127.0.0.1:5173';
let mainWindow: BrowserWindow | null = null;
let workspaceManager: WorkspaceManager | null = null;
let closingForWorkspaceCleanup = false;

function isAllowedNavigation(
  url: string,
  rendererUrl: string | undefined,
  rendererFileUrl: string,
): boolean {
  if (!rendererUrl) return url === rendererFileUrl;

  try {
    return new URL(url).origin === new URL(rendererUrl).origin;
  } catch {
    return false;
  }
}

function validateDevelopmentRendererUrl(rendererUrl: string): void {
  const parsedUrl = new URL(rendererUrl);
  if (parsedUrl.origin !== developmentRendererOrigin) {
    throw new Error(`Unexpected electron-vite Renderer URL: ${rendererUrl}`);
  }
}

export function createMainWindow(): BrowserWindow {
  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  if (rendererUrl) validateDevelopmentRendererUrl(rendererUrl);

  const rendererFilePath = join(app.getAppPath(), 'out', 'renderer', 'index.html');
  const rendererFileUrl = pathToFileURL(rendererFilePath).toString();
  const preloadPath = fileURLToPath(new URL('../preload/index.cjs', import.meta.url));
  const mobileGui = process.env.MOCHI_GUI_PROFILE === 'mobile';
  const window = new BrowserWindow({
    width: mobileGui ? 440 : 1000,
    height: mobileGui ? 820 : 700,
    title: 'Mochi',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      preload: preloadPath,
    },
  });

  const preventUnexpectedNavigation = (
    event: Electron.Event,
    navigationUrl: string,
  ): void => {
    if (!isAllowedNavigation(navigationUrl, rendererUrl, rendererFileUrl)) {
      event.preventDefault();
    }
  };

  window.webContents.on('will-navigate', preventUnexpectedNavigation);
  window.webContents.on('will-redirect', preventUnexpectedNavigation);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });

  mainWindow = window;
  const load = rendererUrl ? window.loadURL(rendererUrl) : window.loadFile(rendererFilePath);
  void load.catch((error: unknown) => {
    console.error('Failed to load the Mochi Renderer', error);
    app.quit();
  });

  return window;
}

void app
  .whenReady()
  .then(async () => {
    workspaceManager = createWorkspaceManager({
      userDataPath: app.getPath('userData'),
      chooseDirectory: async () => {
        const result = await dialog.showOpenDialog({
          properties: ['openDirectory', 'createDirectory'],
        });
        return result.canceled ? undefined : result.filePaths[0];
      },
      onStateChanged: (state) => {
        mainWindow?.webContents.send(WORKSPACE_STATE_CHANGED_CHANNEL, state);
      },
    });

    await workspaceManager.initialize();
    registerAppPingHandler(() => mainWindow?.webContents ?? null);
    registerWorkspaceHandlers(
      () => mainWindow?.webContents ?? null,
      workspaceManager,
    );
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  })
  .catch((error: unknown) => {
    console.error('Failed to initialize the Mochi desktop application', error);
    app.quit();
  });

app.on('before-quit', (event) => {
  if (!workspaceManager || closingForWorkspaceCleanup) return;
  event.preventDefault();
  closingForWorkspaceCleanup = true;
  void workspaceManager
    .close()
    .then(() => app.quit())
    .catch((error: unknown) => {
      console.error('Failed to close Workspace storage cleanly', error);
      app.quit();
    });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
