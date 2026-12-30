// The build uses this in place of react/jsx-runtime (see vite.config.ts), so every text that is drawn passes src/lib/i18n.ts.
import * as React from 'react/jsx-runtime';
import { translateProps, translating } from '../lib/i18n';
type Make = (type: never, props: never, key?: string) => unknown;
const pass = (make: Make) => (type: unknown, props: Record<string, unknown>, key?: string) => make(type as never, (translating() ? translateProps(type, props) : props) as never, key);
export const Fragment = React.Fragment;
export const jsx = pass(React.jsx as Make);
export const jsxs = pass(React.jsxs as Make);
