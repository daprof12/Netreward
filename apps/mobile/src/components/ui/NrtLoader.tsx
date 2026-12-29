import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import NrtLogo from './NrtLogo';

interface NrtLoaderProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

/** Full-screen loading state. It keeps the splash screen's colour, so the change between them is not visible. */
export default function NrtLoader({ message = 'Loading…', size = 'lg' }: NrtLoaderProps) {
  const reduced = useReducedMotion();
  const glow = useSharedValue(0);
  const bar = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    glow.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, true);
    bar.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1);
  }, [reduced, glow, bar]);

  const dim = size === 'sm' ? 56 : size === 'md' ? 76 : 96;
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.5 + glow.value * 0.5, transform: [{ scale: 0.92 + glow.value * 0.14 }] }));
  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateX: reduced ? 0 : -53 + bar.value * 185 }] }));

  return (
    <View style={[StyleSheet.absoluteFill, styles.container]} accessibilityRole="progressbar" accessibilityLabel={message}>
      <View style={styles.mark}>
        <Animated.View style={[styles.glow, glowStyle]}>
          <Svg width={dim * 2} height={dim * 2}>
            <Defs>
              <RadialGradient id="nrtGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#22aa0a" stopOpacity={0.4} /><Stop offset="1" stopColor="#22aa0a" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#nrtGlow)" />
          </Svg>
        </Animated.View>
        <NrtLogo size={dim} loop />
      </View>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, reduced && { width: '100%' }, barStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#0d0d1a', alignItems: 'center', justifyContent: 'center', gap: 24, zIndex: 9999 },
  mark: { alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute' },
  message: { fontSize: 14, color: '#a1a1aa' },
  track: { width: 132, height: 3, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(34,170,10,0.2)' },
  bar: { width: 53, height: 3, borderRadius: 3, backgroundColor: '#3dbb10' },
});
