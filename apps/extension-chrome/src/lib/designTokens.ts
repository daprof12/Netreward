// NetReward's design system: one set of colours, corners and shadows for the web, desktop, phone and extension.
// The same file is used by every app. The web and the extension have these values in their index.css, the phone app reads them from here.
// After a change: `node check-shared.mjs --copy`, then `node check-shared.mjs` tells which css values still differ.
export const tokens = {
  light: {
    'bg-primary': '#FFFFFF', 'bg-secondary': '#F6F8FA', 'bg-card': '#FFFFFF', 'text-primary': '#1A1A2E', 'text-secondary': '#5B6472', 'accent-primary': '#047857',
    'glass-bg': 'rgba(255,255,255,0.7)', 'glass-border': 'rgba(15,23,42,0.1)',
  },
  dark: {
    'bg-primary': '#0D1117', 'bg-secondary': '#161B22', 'bg-card': '#1C2128', 'text-primary': '#E6EDF3', 'text-secondary': '#8B949E', 'accent-primary': '#059669',
    'glass-bg': 'rgba(22,27,34,0.7)', 'glass-border': 'rgba(48,54,61,0.5)',
  },
} as const;

/** Colours that depend on what they are used for. */
export const uses = {
  light: { glass: '#FFFFFF', accentText: '#03664A', accentFill: '#047857', green: '#166534', emerald: '#065F46', amber: '#92400E', orange: '#9A3412', red: '#B91C1C', blue: '#1D4ED8', purple: '#7E22CE', violet: '#6D28D9' },
  dark: { glass: '#13181F', accentText: '#34D399', accentFill: '#047F5B', green: '#4ADE80', emerald: '#34D399', amber: '#FBBF24', orange: '#FB923C', red: '#F87171', blue: '#60A5FA', purple: '#C084FC', violet: '#A78BFA' },
} as const;

/** Corners, by the names used in the web classes (rounded-md, -lg, -xl, -2xl). */
export const radius = { sm: 12, md: 14, lg: 16, xl: 20, '2xl': 16, '3xl': 24 } as const;
export const shadow = { glass: '0 4px 30px rgba(0,0,0,0.1)', card: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)' } as const;
/** The balance card. */
export const balanceGradient = { light: ['#047857', '#7C3AED', '#6366F1'], dark: ['#059669', '#7C3AED', '#6366F1'] } as const;
