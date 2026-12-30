export const MIN_TOUCH = 44;
export interface TouchEdges { x: number; y: number }
/** How much touch area a part of this size needs on each side to reach 44 by 44. Null when it is large enough. */
export function extraTouch(width: number, height: number): TouchEdges | null {
  const x = Math.max(0, Math.ceil((MIN_TOUCH - width) / 2)), y = Math.max(0, Math.ceil((MIN_TOUCH - height) / 2));
  return x || y ? { x, y } : null;
}
