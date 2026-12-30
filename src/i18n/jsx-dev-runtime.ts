import * as React from 'react/jsx-dev-runtime';
import { translateProps, translating } from '../lib/i18n';
type Make = (type: unknown, props: unknown, ...rest: unknown[]) => unknown;
export const Fragment = React.Fragment;
export const jsxDEV: Make = (type, props, ...rest) => (React.jsxDEV as Make)(type, translating() ? translateProps(type, props as Record<string, unknown>) : props, ...rest);
