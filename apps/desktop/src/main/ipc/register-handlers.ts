import { ipcMain } from 'electron';
import type { WebContents } from 'electron';
import {
  APP_PING_CHANNEL,
  AppPingResultSchema,
} from '@mochi/contracts';

export function registerAppPingHandler(
  getExpectedWebContents: () => WebContents | null,
  createPingResult: () => unknown = () => ({
    ok: true,
    message: 'pong',
  }),
): void {
  ipcMain.handle(APP_PING_CHANNEL, (event) => {
    const expectedWebContents = getExpectedWebContents();

    if (!expectedWebContents || event.sender !== expectedWebContents) {
      throw new Error('Rejected unauthorized IPC sender');
    }

    if (
      !event.senderFrame ||
      event.senderFrame !== expectedWebContents.mainFrame
    ) {
      throw new Error('Rejected IPC call outside the expected main frame');
    }

    return AppPingResultSchema.parse(createPingResult());
  });
}
