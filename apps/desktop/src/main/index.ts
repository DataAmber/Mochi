import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerAppPingHandler } from './ipc/register-handlers.js';

const developmentRendererOrigin = 'http://127.0.0.1:5173';
let mainWindow: BrowserWindow | null = null;

function isAllowedNavigation(
  url: string,
  rendererUrl: string | undefined,
  rendererFileUrl: string,
): boolean {
  if (!rendererUrl) {
    return url === rendererFileUrl;
  }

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
  if (rendererUrl) {
    validateDevelopmentRendererUrl(rendererUrl);
  }

  const rendererFilePath = join(app.getAppPath(), 'out', 'renderer', 'index.html');
  const rendererFileUrl = pathToFileURL(rendererFilePath).toString();
  const preloadPath = fileURLToPath(
    new URL('../preload/index.cjs', import.meta.url),
  );
  const window = new BrowserWindow({
    width: 1000,
    height: 700,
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
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  mainWindow = window;
  const load = rendererUrl
    ? window.loadURL(rendererUrl)
    : window.loadFile(rendererFilePath);
  void load.catch((error: unknown) => {
    console.error('Failed to load the Mochi Renderer', error);
    app.quit();
  });

  return window;
}

void app
  .whenReady()
  .then(() => {
    registerAppPingHandler(() => mainWindow?.webContents ?? null);
    createMainWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  })
  .catch((error: unknown) => {
    console.error('Failed to initialize the Mochi desktop application', error);
    app.quit();
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
