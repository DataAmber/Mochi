import type { AppPingResult } from '@mochi/contracts';

declare global {
  interface Window {
    mochi: {
      app: {
        ping: () => Promise<AppPingResult>;
      };
    };
  }
}

export {};
