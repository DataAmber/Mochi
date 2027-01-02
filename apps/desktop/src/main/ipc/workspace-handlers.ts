import { ipcMain } from 'electron';
import type { IpcMainInvokeEvent, WebContents } from 'electron';
import {
  WORKSPACE_GET_STATE_CHANNEL,
  WORKSPACE_SELECT_CHANNEL,
  WorkspaceStateSchema,
} from '@mochi/contracts';
import type { WorkspaceManager } from '../workspace-manager.js';

function authorize(
  event: IpcMainInvokeEvent,
  getExpectedWebContents: () => WebContents | null,
): void {
  const expectedWebContents = getExpectedWebContents();
  if (!expectedWebContents || event.sender !== expectedWebContents) {
    throw new Error('Rejected unauthorized IPC sender');
  }
  if (!event.senderFrame || event.senderFrame !== expectedWebContents.mainFrame) {
    throw new Error('Rejected IPC call outside the expected main frame');
  }
}

export function registerWorkspaceHandlers(
  getExpectedWebContents: () => WebContents | null,
  manager: WorkspaceManager,
): void {
  ipcMain.handle(WORKSPACE_GET_STATE_CHANNEL, (event, ...args: unknown[]) => {
    authorize(event, getExpectedWebContents);
    if (args.length > 0) throw new Error('Workspace state request accepts no arguments');
    return WorkspaceStateSchema.parse(manager.getState());
  });

  ipcMain.handle(WORKSPACE_SELECT_CHANNEL, async (event, ...args: unknown[]) => {
    authorize(event, getExpectedWebContents);
    if (args.length > 0) throw new Error('Workspace selection request accepts no arguments');
    return WorkspaceStateSchema.parse(await manager.selectWorkspace());
  });
}
