// The Solana libraries expect a few things from Node. Imported first by the pages that use them, and nowhere else.
import { Buffer } from 'buffer';

const w = window as any;
w.Buffer ??= Buffer;
w.process ??= { env: {}, browser: true, version: '', versions: {}, nextTick: (cb: () => void) => setTimeout(cb, 0) };
