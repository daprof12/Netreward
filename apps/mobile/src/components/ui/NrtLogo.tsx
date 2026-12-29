import React, { useEffect } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CYCLE = 2400;
const EASE = Easing.bezierFn(0.6, 0, 0.3, 1);

// The same drawing as src/components/ui/NrtLogo.tsx on the web, with the length of every line.
const LINES = [
  { d: 'M258 160H413V392L258 456L103 392V160Z', len: 1112, w: 13, i: 0 },
  { d: 'M258 158L179 210L103 160L152 268L103 392L179 340L258 381', len: 621, w: 13, i: 1 },
  { d: 'M258 158L337 210L413 160L364 268L413 392L337 340L258 381', len: 621, w: 13, i: 2 },
  { d: 'M258 456L179 340L152 268L179 210L258 268L179 340', len: 489, w: 13, i: 3 },
  { d: 'M258 456L337 340L364 268L337 210L258 268L337 340', len: 489, w: 13, i: 4 },
  { d: 'M258 158V456', len: 300, w: 13, i: 5 },
  { d: 'M152 268H364', len: 214, w: 13, i: 6 },
  { d: 'M258 158C218 144 156 120 156 91C156 73 179 66 199 72C225 81 241 116 258 158', len: 291, w: 15, i: 9 },
  { d: 'M258 158C298 144 360 120 360 91C360 73 337 66 317 72C291 81 275 116 258 158', len: 291, w: 15, i: 9 },
];
const NODES = [
  [258, 158, 17], [102, 162, 15], [414, 162, 15], [179, 210, 13], [337, 210, 13], [152, 268, 13], [258, 268, 14],
  [364, 268, 13], [179, 340, 13], [337, 340, 13], [103, 392, 15], [413, 392, 15], [258, 381, 13], [258, 454, 16],
];

/** Drawn, held, wiped: the same steps as the web logo. */
function Line({ d, len, w, i, t }: (typeof LINES)[number] & { t: SharedValue<number> }) {
  const animatedProps = useAnimatedProps(() => {
    const p = (t.value - (i * 50) / CYCLE + 1) % 1;
    const at = p < 0.42 ? 1 - EASE(p / 0.42) : p < 0.68 ? 0 : -EASE((p - 0.68) / 0.32);
    return { strokeDashoffset: at * len, strokeOpacity: Math.abs(at) > 0.99 ? 0 : 1 };
  });
  return <AnimatedPath animatedProps={animatedProps} d={d} strokeWidth={w} strokeDasharray={[len, len]} />;
}

interface NrtLogoProps {
  size?: number;
  /** For loading: the gift is drawn, tied with a bow, and starts again. */
  loop?: boolean;
}

export default function NrtLogo({ size = 96, loop = false }: NrtLogoProps) {
  const still = useReducedMotion() || !loop;
  const t = useSharedValue(0);

  useEffect(() => {
    if (still) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: CYCLE, easing: Easing.linear }), -1);
  }, [still, t]);

  return (
    <Svg width={size} height={size} viewBox="0 0 512 512">
      <Defs>
        <LinearGradient id="nrtTile" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#6fd41c" /><Stop offset="0.55" stopColor="#1ca404" /><Stop offset="1" stopColor="#008c00" />
        </LinearGradient>
      </Defs>
      <Rect width={512} height={512} rx={100} fill="url(#nrtTile)" />
      <G fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
        <G opacity={still ? 1 : 0.26}>
          {LINES.map((l) => <Path key={l.d} d={l.d} strokeWidth={l.w} />)}
        </G>
        {!still && LINES.map((l) => <Line key={l.d} {...l} t={t} />)}
      </G>
      <G fill="#fff">{NODES.map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} />)}</G>
    </Svg>
  );
}
