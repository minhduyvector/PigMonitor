import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import { HUMAN } from "../../shared/piggery/mail.ts";
import { Avatar, AVATAR_SM } from "../kit/avatar.tsx";
import { useAvatarImage, useBuiltInAvatar } from "./avatars.tsx";
import { SPACING, text } from "../kit/theme.ts";
import { paint, usePalette } from "./palette.tsx";

export function RoleAvatar({ theme, name, role, id, size, dim }: { theme: PluginTheme; name: string; role: string | undefined; id: string; size?: number; dim?: boolean }) {
  const imageId = useAvatarImage(id);
  const builtIn = useBuiltInAvatar(id);
  const human = role === HUMAN;
  return <Avatar theme={theme} name={name} colour={paint(usePalette(theme), role, id)} size={size} icon={human ? "User" : undefined} imageId={human ? undefined : imageId} fallbackUri={human ? undefined : builtIn} dim={dim} />;
}

export function AvatarStack({ theme, people, max = 5 }: { theme: PluginTheme; people: { id: string; name: string; role?: string; dim?: boolean }[]; max?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -6, borderRadius: AVATAR_SM / 2 + 1, borderWidth: 1.5, borderColor: theme.colors.surface0 }}>
          <RoleAvatar theme={theme} name={p.name} role={p.role} id={p.id} size={AVATAR_SM} dim={p.dim} />
        </View>
      ))}
      {rest > 0 ? <Text style={[text(theme, "label"), { marginLeft: SPACING[1] }]}>{`+${rest}`}</Text> : null}
    </View>
  );
}
