import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { harnesses, harnessModels, templates, tierSettings } from "../../shared/rpc.ts";
import { guessTiers, HARNESSES, type HarnessModel, type HarnessStatus, type TemplatesPage, type TierPins } from "../../shared/piggery/templates.ts";
import { messageOf } from "../../shared/errors.ts";
import { QUIET_MS, type Failed } from "../kit/poll.ts";

type Harness = (typeof HARNESSES)[number];

export interface Catalog {
  models: HarnessModel[] | null;
  error: string | null;
}

export interface Catalogs {
  of: (harness: string) => Catalog;
  ask: (harness: string, fresh?: boolean) => void;
}

const LOADING: Catalog = { models: null, error: null };

export const CatalogsContext = createContext<Catalogs>({ of: () => LOADING, ask: () => undefined });

export function useCatalogs(): Catalogs {
  const call = useRpc(harnessModels);
  const [known, setKnown] = useState<Record<string, Catalog>>({});
  const asked = useRef(new Set<string>());
  const ask = useCallback(
    (harness: string, fresh = false) => {
      if (!(HARNESSES as readonly string[]).includes(harness) || (asked.current.has(harness) && !fresh)) return;
      asked.current.add(harness);
      const set = (catalog: Catalog) => setKnown((all) => ({ ...all, [harness]: catalog }));
      if (fresh) set(LOADING);
      const fail = (error: string) => {
        asked.current.delete(harness);
        set({ models: [], error });
      };
      call({ harness: harness as Harness, fresh }).then((r) => (r.ok ? set({ models: r.models, error: null }) : fail(r.error)), (error: unknown) => fail(messageOf(error)));
    },
    [call],
  );
  return useMemo(() => ({ of: (harness) => known[harness] ?? LOADING, ask }), [known, ask]);
}

export const useCatalog = () => useContext(CatalogsContext);

export interface TemplatesData {
  page: TemplatesPage | null;
  error: Failed | null;
  statuses: HarnessStatus[];
  reload: () => Promise<void>;
}

export function useTemplates(): TemplatesData {
  const callPage = useRpc(templates);
  const callStatuses = useRpc(harnesses);
  const [state, setState] = useState<{ page: TemplatesPage | null; error: Failed | null }>({ page: null, error: null });
  const [statuses, setStatuses] = useState<HarnessStatus[]>([]);
  const live = useRef(true);
  const reload = useCallback(async () => {
    const fail = (error: Failed) => live.current && setState((s) => ({ ...s, error }));
    try {
      const r = await callPage({});
      if (!r.ok) fail({ code: r.code, message: r.error });
      else if (live.current) setState({ page: r, error: null });
    } catch (error) {
      fail({ code: "failed", message: messageOf(error) });
    }
  }, [callPage]);
  useEffect(() => {
    live.current = true;
    void reload();
    void callStatuses({}).then((r) => r.ok && live.current && setStatuses(r.harnesses), () => undefined);
    const timer = setInterval(() => void reload(), QUIET_MS);
    return () => {
      live.current = false;
      clearInterval(timer);
    };
  }, [reload, callStatuses]);
  return { ...state, statuses, reload };
}

// The tiers behind the presets: the user's own, or a guess from what the default harness offers.
export function useTiers(harness: string): { tiers: TierPins; own: boolean; save: (tiers: TierPins | undefined) => Promise<boolean> } {
  const stored = useSettings(tierSettings);
  const catalogs = useCatalog();
  useEffect(() => catalogs.ask(harness), [catalogs, harness]);
  const { models } = catalogs.of(harness);
  const guessed = useMemo(() => guessTiers(harness, models ?? []), [harness, models]);
  const own = stored.status === "ready" ? stored.values.tiers : undefined;
  return {
    tiers: own ?? guessed,
    own: own !== undefined,
    save: async (tiers) => {
      if (stored.status !== "ready") return false;
      const saved = await stored.save({ tiers }, stored.revision);
      if (!saved) await stored.reload();
      return saved;
    },
  };
}
