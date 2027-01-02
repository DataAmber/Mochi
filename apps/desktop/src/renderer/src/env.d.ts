import type { AppPingResult, WorkspaceState } from '@mochi/contracts';

declare global {
  interface Window {
    mochi: {
      app: {
        ping: () => Promise<AppPingResult>;
      };
      workspace: {
        getState: () => Promise<WorkspaceState>;
        select: () => Promise<WorkspaceState>;
        onStateChanged: (listener: (state: WorkspaceState) => void) => () => void;
      };
    };
  }
}

export {};
