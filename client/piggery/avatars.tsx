import { useSettings } from "@getpaseo/plugin/client";
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { assignAvatars, AVATAR_GROUPS, avatarPeopleOf, builtInAvatars, DEFAULT_AVATAR_SETTINGS, type AvatarGroupKey, type AvatarPerson, type AvatarSettlement } from "../../shared/piggery/avatar.ts";
import type { View as PigView } from "../../shared/piggery/view.ts";
import { avatarSettings } from "../../shared/rpc.ts";
import { DEFAULT_AVATARS } from "./default-avatars.ts";

const NO_AVATARS: ReadonlyMap<string, string> = new Map();

const SAVE_DELAY_MS = 1000;

const BUILT_IN_COUNTS = Object.fromEntries(AVATAR_GROUPS.map((group) => [group, DEFAULT_AVATARS[group].length])) as Record<AvatarGroupKey, number>;

const AvatarsContext = createContext<ReadonlyMap<string, string>>(NO_AVATARS);

const BuiltInContext = createContext<ReadonlyMap<string, string>>(NO_AVATARS);

// The picture that comes with PigMonitor for each person, for whoever has none of their own.
export function useBuiltInAvatars(people: readonly AvatarPerson[], on: boolean): ReadonlyMap<string, string> {
  return useMemo(() => (on ? new Map([...builtInAvatars(people, BUILT_IN_COUNTS)].map(([id, { group, index }]) => [id, DEFAULT_AVATARS[group][index]])) : NO_AVATARS), [people, on]);
}

export function useSettledAvatars(people: readonly AvatarPerson[]): AvatarSettlement {
  const stored = useSettings(avatarSettings);
  const revision = stored.status === "ready" ? stored.revision : null;
  const settings = stored.status === "ready" ? stored.values : DEFAULT_AVATAR_SETTINGS;
  const settled = useMemo(() => assignAvatars(people, settings), [people, settings]);
  const latest = useRef(stored);
  latest.current = stored;
  const tried = useRef("");
  const attempt = revision !== null && people.length > 0 && settled.changed ? `${revision}:${JSON.stringify(settled.settings.assigned)}` : "";
  useEffect(() => {
    if (attempt === "" || revision === null || tried.current === attempt) return;
    const timer = setTimeout(async () => {
      tried.current = attempt;
      if (!(await latest.current.save(settled.settings, revision))) await latest.current.reload();
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [attempt]);
  return settled;
}

export function StoredAvatars({ view, children }: { view: PigView | null; children: ReactNode }) {
  const people = useMemo(() => (view ? avatarPeopleOf(view) : []), [view]);
  const settled = useSettledAvatars(people);
  const builtIn = useBuiltInAvatars(people, settled.settings.builtIn);
  return (
    <AvatarsContext.Provider value={view ? settled.avatars : NO_AVATARS}>
      <BuiltInContext.Provider value={builtIn}>{children}</BuiltInContext.Provider>
    </AvatarsContext.Provider>
  );
}

export function useAvatarImage(id: string): string | undefined {
  return useContext(AvatarsContext).get(id);
}

export function useBuiltInAvatar(id: string): string | undefined {
  return useContext(BuiltInContext).get(id);
}
