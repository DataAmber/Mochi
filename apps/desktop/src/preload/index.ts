import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import {
  APP_PING_CHANNEL,
  WORKSPACE_GET_STATE_CHANNEL,
  WORKSPACE_SELECT_CHANNEL,
  WORKSPACE_STATE_CHANGED_CHANNEL,
  WorkspaceStateSchema,
} from '@mochi/contracts';
import type { WorkspaceState } from '@mochi/contracts';

contextBridge.exposeInMainWorld('mochi', {
  app: {
    ping: () => ipcRenderer.invoke(APP_PING_CHANNEL),
  },
  workspace: {
    getState: async (): Promise<WorkspaceState> =>
      WorkspaceStateSchema.parse(await ipcRenderer.invoke(WORKSPACE_GET_STATE_CHANNEL)),
    select: async (): Promise<WorkspaceState> =>
      WorkspaceStateSchema.parse(await ipcRenderer.invoke(WORKSPACE_SELECT_CHANNEL)),
    onStateChanged: (listener: (state: WorkspaceState) => void) => {
      const handler = (_event: IpcRendererEvent, value: unknown): void => {
        listener(WorkspaceStateSchema.parse(value));
      };
      ipcRenderer.on(WORKSPACE_STATE_CHANGED_CHANNEL, handler);
      return () => {
        ipcRenderer.removeListener(WORKSPACE_STATE_CHANGED_CHANNEL, handler);
      };
    },
  },
});
