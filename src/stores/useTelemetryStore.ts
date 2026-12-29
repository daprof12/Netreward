import { create } from 'zustand';

const KEY = 'nrt_tracking';

interface TelemetryState {
  /** Whether the desktop app may count this computer's internet use. Switched in the tray menu and remembered. */
  isTracking: boolean;
  setTracking: (on: boolean) => void;
}

export const useTelemetryStore = create<TelemetryState>((set) => ({
  isTracking: localStorage.getItem(KEY) !== 'off',
  setTracking: (on) => {
    localStorage.setItem(KEY, on ? 'on' : 'off');
    set({ isTracking: on });
  },
}));
