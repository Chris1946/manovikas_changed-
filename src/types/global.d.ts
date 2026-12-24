import type { ManovikasAPI } from '../../electron/preload';

declare global {
  interface Window {
    manovikas: ManovikasAPI;
  }
}

export {};
