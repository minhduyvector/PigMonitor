import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { isWeb } from "./platform.ts";
import { tint } from "./theme.ts";

// The motion of TavrixUI's Agent Crew, in React Native. Reduced motion turns all of it off.

export const NATIVE_DRIVER = !isWeb;

export const EASE_OUT = Easing.bezier(0.32, 0.72, 0.24, 1);

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => live && setReduced(on))
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      live = false;
      subscription?.remove();
    };
  }, []);
  return reduced;
}

// Runs 0 → 1 over `duration`, again and again while `on`; rests at 0 otherwise.
export function useLoop(on: boolean, duration: number): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    value.setValue(0);
    if (!on) return;
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }));
    loop.start();
    return () => loop.stop();
  }, [on, duration, value]);
  return value;
}

// Runs 0 → 1 once, after `delay`, when it mounts; with reduced motion it starts at 1.
export function useOnce(duration: number, delay = 0): Animated.Value {
  const reduced = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const run = Animated.timing(value, { toValue: 1, duration, delay, easing: EASE_OUT, useNativeDriver: NATIVE_DRIVER });
    run.start();
    return () => run.stop();
  }, [reduced, duration, delay, value]);
  return value;
}

// Fades in and rises a few pixels, like a crew's cards when it opens; lift 0 only fades.
export function Appear({ delay = 0, lift = 6, style, children }: { delay?: number; lift?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const shown = useOnce(280, delay);
  const translateY = shown.interpolate({ inputRange: [0, 1], outputRange: [lift, 0] });
  return <Animated.View style={[style, { opacity: shown, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

export function Spinner({ colour, size = 10 }: { colour: string; size?: number }) {
  const reduced = useReducedMotion();
  const turn = useLoop(!reduced, 900);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: tint(colour, "40"), borderTopColor: colour, transform: [{ rotate }] }} />;
}

const SHINE_BAND = 56;

// A band of `colour` that sweeps across the text while `on`, like a working agent's line in Agent Crew.
export function ShineText({ on, colour, style, numberOfLines, children }: { on: boolean; colour: string; style: StyleProp<TextStyle>; numberOfLines?: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const run = on && !reduced && width > 0;
  const sweep = useLoop(run, 2000);
  const x = sweep.interpolate({ inputRange: [0, 1], outputRange: [-SHINE_BAND, width] });
  const back = sweep.interpolate({ inputRange: [0, 1], outputRange: [SHINE_BAND, -width] });
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text style={style} numberOfLines={numberOfLines}>
        {children}
      </Text>
      {run ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: SHINE_BAND, overflow: "hidden", transform: [{ translateX: x }] }}>
          <Animated.View style={{ width, transform: [{ translateX: back }] }}>
            <Text style={[style, { color: colour }]} numberOfLines={numberOfLines}>
              {children}
            </Text>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

// How long a handoff's light runs along a connector, and when the card it reaches lights up.
export const LIGHT_MS = 520;
export const ARRIVAL_SHOWN_MS = 2500;

export function isFresh(stamp: number | undefined): stamp is number {
  return stamp !== undefined && Date.now() - stamp < ARRIVAL_SHOWN_MS;
}

const LIGHT = 12;

// A short light that runs along an elbow: first sideways from `fromX` to `x` at y 0, then down to `toY`. Set `fromX` to `x` to run only down, `toY` to 0 to run only sideways.
export function Light({ colour, fromX, x, toY, edge }: { colour: string; fromX: number; x: number; toY: number; edge: number }) {
  const reduced = useReducedMotion();
  const along = useRef(new Animated.Value(0)).current;
  const down = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const sideways = fromX === x ? 0 : toY === 0 ? 1 : 0.5;
    const run = Animated.sequence([
      Animated.timing(along, { toValue: 1, duration: LIGHT_MS * sideways, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(down, { toValue: 1, duration: LIGHT_MS * (1 - sideways), easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
    ]);
    run.start();
    return () => run.stop();
  }, [reduced, along, down, fromX, x, toY]);
  if (reduced) return null;
  const left = fromX < x;
  const flat = along.interpolate({ inputRange: [0, 1], outputRange: [left ? fromX - LIGHT : fromX, left ? x - LIGHT : x] });
  const fallen = down.interpolate({ inputRange: [0, 1], outputRange: [-LIGHT, toY] });
  const sidewaysOpacity = down.interpolate({ inputRange: [0, 0.01, 1], outputRange: [1, 0, 0] });
  const downOpacity = down.interpolate({ inputRange: [0, 0.01, 0.85, 1], outputRange: [0, 1, 1, 0] });
  const width = edge + 1;
  return (
    <>
      {fromX === x ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: -width / 2 + edge / 2, width: LIGHT, height: width, borderRadius: width, backgroundColor: colour, opacity: sidewaysOpacity, transform: [{ translateX: flat }] }} />}
      {toY === 0 ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", left: x - width / 2, top: 0, width, height: LIGHT, borderRadius: width, backgroundColor: colour, opacity: downOpacity, transform: [{ translateY: fallen }] }} />}
    </>
  );
}

const FLOOR_BANDS = Array.from({ length: 12 }, (_, i) => Math.round(0x40 * (1 - i / 12) ** 2).toString(16).padStart(2, "0"));

// The card a handoff reaches lights up in its own colour from the top edge, then fades: Agent Crew's Gradient Floor, as stacked bands.
export function Floor({ colour, delay = LIGHT_MS }: { colour: string; delay?: number }) {
  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const run = Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 160, delay, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(fade, { toValue: 0, duration: 1100, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
    ]);
    run.start();
    return () => run.stop();
  }, [reduced, fade, delay]);
  if (reduced) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: fade }}>
      {FLOOR_BANDS.map((alpha, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: tint(colour, alpha) }} />
      ))}
    </Animated.View>
  );
}
