/// <reference types="vite/client" />
import type { SoundingsApi } from '../electron/preload';

declare global {
  interface Window {
    soundings: SoundingsApi;
  }
}
