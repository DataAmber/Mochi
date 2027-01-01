import { contextBridge, ipcRenderer } from 'electron';
import { APP_PING_CHANNEL } from '@mochi/contracts';

contextBridge.exposeInMainWorld('mochi', {
  app: {
    ping: () => ipcRenderer.invoke(APP_PING_CHANNEL),
  },
});
