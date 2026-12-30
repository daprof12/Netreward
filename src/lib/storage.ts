// Where the settings of this app are kept. The phone app has its own version of this file.
const quiet = <T,>(f: () => T) => { try { return f(); } catch { return null; } };
export const customStorage = {
  getItem: (name: string) => quiet(() => localStorage.getItem(name)),
  setItem: (name: string, value: string) => { quiet(() => localStorage.setItem(name, value)); },
  removeItem: (name: string) => { quiet(() => localStorage.removeItem(name)); },
};
