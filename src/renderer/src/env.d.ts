import type { AscendApi } from '../../shared/ipc';

declare global {
  interface Window {
    ascend: AscendApi;
  }
}
