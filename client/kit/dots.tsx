import type { PluginTheme } from "@getpaseo/plugin";
import { Image } from "react-native";
import { isDark } from "./theme.ts";

// One faint dot on a transparent 24 px tile, repeated by the picture itself: a dot as a view each would be thousands of them.
const LIGHT_DOT = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAQAAABKfvVzAAAAHUlEQVR42mP4z0AaZBjVMMI1KAEhbTWMxsOI1wAAfew+Z7qAHZEAAAAASUVORK5CYII=";
const DARK_DOT = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAQAAABKfvVzAAAAGElEQVR42mNgGAWjgCSgAoS01TAKRjwAAE8fAJHVEDO/AAAAAElFTkSuQmCC";

export function Dots({ theme }: { theme: PluginTheme }) {
  return <Image accessible={false} aria-hidden source={{ uri: isDark(theme) ? LIGHT_DOT : DARK_DOT }} resizeMode="repeat" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%" }} />;
}
