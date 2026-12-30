// Use these instead of the ones from react-native: everything you can tap reacts in an area of at least 44 by 44, also when it looks smaller.
// On Android the area ends at the edge of the box around the button, so small buttons need some room around them.
import React, { useState } from 'react';
import { Pressable as RNPressable, TouchableOpacity as RNTouchable, type Insets, type LayoutChangeEvent, type PressableProps, type TouchableOpacityProps, type View } from 'react-native';
import { extraTouch, type TouchEdges } from '@/lib/touchArea';

function useTouchArea(own: PressableProps['hitSlop'], onLayout?: ((e: LayoutChangeEvent) => void) | null) {
  const [extra, setExtra] = useState<TouchEdges | null>(null);
  const given: Insets = typeof own === 'number' ? { top: own, bottom: own, left: own, right: own } : own ?? {};
  return {
    hitSlop: extra ? { top: Math.max(extra.y, given.top ?? 0), bottom: Math.max(extra.y, given.bottom ?? 0), left: Math.max(extra.x, given.left ?? 0), right: Math.max(extra.x, given.right ?? 0) } : own,
    onLayout: (e: LayoutChangeEvent) => {
      const next = extraTouch(e.nativeEvent.layout.width, e.nativeEvent.layout.height);
      setExtra((now) => (now?.x === next?.x && now?.y === next?.y ? now : next));
      onLayout?.(e);
    },
  };
}

export const Pressable = ({ hitSlop, onLayout, ...rest }: PressableProps & { ref?: React.Ref<View> }) => <RNPressable {...rest} {...useTouchArea(hitSlop, onLayout)} />;
export const TouchableOpacity = ({ hitSlop, onLayout, ...rest }: TouchableOpacityProps & { ref?: React.Ref<View> }) => <RNTouchable {...rest} {...useTouchArea(hitSlop, onLayout)} />;
