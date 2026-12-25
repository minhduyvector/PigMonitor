import type { PluginTheme } from "@getpaseo/plugin";
import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import type { Status } from "../../shared/piggery/view.ts";
import { useReducedMotion } from "../kit/motion.tsx";
import { tint } from "../kit/theme.ts";
import { statusColour, usePalette } from "./palette.tsx";

// The one mark for what an agent is doing: filled while it works, waits or has exited, a ring while it is idle.
export function StatusMark({ theme, status, dim, size = 7 }: { theme: PluginTheme; status: Status; dim?: boolean; size?: number }) {
  const c = statusColour(usePalette(theme), status, dim);
  const opacity = usePulse(status === "waiting" && !dim);
  const ring = status === "idle";
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, flexShrink: 0, backgroundColor: ring ? "transparent" : c, borderWidth: ring ? 1.5 : 0, borderColor: tint(c, "aa"), opacity }} />;
}

function usePulse(want: boolean): Animated.Value {
  const opacity = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  const on = want && !reduced;
  useEffect(() => {
    if (!on) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [on, opacity]);
  return opacity;
}
