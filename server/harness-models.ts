import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { ALL_LEVELS, type HarnessModel } from "../shared/piggery/templates.ts";

type Result = { ok: true; models: HarnessModel[] } | { ok: false; code: "missing" | "failed"; error: string };

const TIMEOUT_MS = 20_000;
const KEEP_MS = 10 * 60_000;
const MAX_OUT = 16 << 20;

const PiModel = z.object({ id: z.string(), provider: z.string(), name: z.string().optional(), reasoning: z.boolean().optional(), contextWindow: z.number().optional(), thinkingLevelMap: z.record(z.string(), z.string().nullable()).nullish() });

// pi's own rule (getSupportedThinkingLevels): null is not supported; xhigh and max only when the model names them.
export function piLevels(model: Pick<z.output<typeof PiModel>, "reasoning" | "thinkingLevelMap">): string[] {
  if (!model.reasoning) return ["off"];
  return ALL_LEVELS.filter((level) => {
    const mapped = model.thinkingLevelMap?.[level];
    return mapped !== null && (mapped !== undefined || (level !== "xhigh" && level !== "max"));
  });
}

export function piModels(answer: unknown): HarnessModel[] | null {
  const parsed = z.object({ type: z.literal("response"), command: z.literal("get_available_models"), data: z.object({ models: z.array(z.unknown()) }) }).safeParse(answer);
  if (!parsed.success) return null;
  return parsed.data.data.models.flatMap((raw) => {
    const model = PiModel.safeParse(raw);
    if (!model.success) return [];
    const { id, provider, name, contextWindow } = model.data;
    return [{ id: `${provider}/${id}`, levels: piLevels(model.data), ...(name ? { name } : {}), ...(contextWindow ? { context: contextWindow } : {}) }];
  });
}

const ClaudeModel = z.object({ value: z.string(), displayName: z.string().optional(), supportedEffortLevels: z.array(z.string()).optional() });

export function claudeModels(answer: unknown): HarnessModel[] | null {
  const parsed = z.object({ type: z.literal("control_response"), response: z.object({ response: z.object({ models: z.array(z.unknown()) }) }) }).safeParse(answer);
  if (!parsed.success) return null;
  return parsed.data.response.response.models.flatMap((raw) => {
    const model = ClaudeModel.safeParse(raw);
    if (!model.success || model.data.value === "default") return [];
    return [{ id: model.data.value, levels: model.data.supportedEffortLevels ?? [], ...(model.data.displayName ? { name: model.data.displayName } : {}) }];
  });
}

interface Asker {
  args: string[];
  ask: unknown;
  read: (answer: unknown) => HarnessModel[] | null;
}

// Each asks the harness itself, sends no prompt, and leaves no session behind.
const ASKERS: Record<string, Asker> = {
  pi: { args: ["--mode", "rpc", "--no-session"], ask: { id: "1", type: "get_available_models" }, read: piModels },
  claude: { args: ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--strict-mcp-config", "--no-session-persistence", "--settings", '{"disableAllHooks":true}'], ask: { type: "control_request", request_id: "1", request: { subtype: "initialize" } }, read: claudeModels },
};

// Paseo's daemon may have started with a shorter PATH than the user's shell, where piggery finds its harnesses.
function searchPath(): string {
  const home = homedir();
  const more = [".local/bin", ".pi/agent/bin", ".bun/bin", ".npm-global/bin"].map((dir) => path.join(home, dir));
  return [...new Set([...(process.env.PATH ?? "").split(path.delimiter), ...more, "/opt/homebrew/bin", "/usr/local/bin"])].filter(Boolean).join(path.delimiter);
}

function askHarness(cmd: string, { args, ask, read }: Asker, timeoutMs: number): Promise<Result> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: tmpdir(), env: { ...process.env, PATH: searchPath(), PIGGERY_DISABLED: "1" }, stdio: ["pipe", "pipe", "ignore"] });
    let rest = "";
    let seen = 0;
    let done = false;
    const finish = (result: Result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, code: "failed", error: `${cmd} did not list its models within ${timeoutMs / 1000}s.` }), timeoutMs);
    child.on("error", (error: NodeJS.ErrnoException) => finish(error.code === "ENOENT" ? { ok: false, code: "missing", error: `${cmd} was not found on PATH.` } : { ok: false, code: "failed", error: error.message }));
    child.on("exit", () => finish({ ok: false, code: "failed", error: `${cmd} ended before it listed its models.` }));
    child.stdin.on("error", () => undefined);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      seen += chunk.length;
      if (seen > MAX_OUT) return finish({ ok: false, code: "failed", error: `${cmd} printed too much.` });
      rest += chunk;
      for (let end = rest.indexOf("\n"); end >= 0; end = rest.indexOf("\n")) {
        const line = rest.slice(0, end);
        rest = rest.slice(end + 1);
        let answer: unknown;
        try {
          answer = JSON.parse(line);
        } catch {
          continue;
        }
        const models = read(answer);
        if (models) return finish({ ok: true, models });
      }
    });
    child.stdin.write(`${JSON.stringify(ask)}\n`);
  });
}

export class HarnessModels {
  private readonly home: string;
  private readonly timeoutMs: number;
  private readonly kept = new Map<string, { at: number; result: Promise<Result> }>();

  constructor(home: string, timeoutMs = TIMEOUT_MS) {
    this.home = home;
    this.timeoutMs = timeoutMs;
  }

  list(harness: string, fresh = false): Promise<Result> {
    const asker = ASKERS[harness];
    if (!asker) return Promise.resolve({ ok: true, models: [] });
    const kept = this.kept.get(harness);
    if (kept && !fresh && Date.now() - kept.at < KEEP_MS) return kept.result;
    const result = this.command(harness).then((cmd) => askHarness(cmd, asker, this.timeoutMs));
    this.kept.set(harness, { at: Date.now(), result });
    void result.then((r) => {
      if (!r.ok && this.kept.get(harness)?.result === result) this.kept.delete(harness);
    });
    return result;
  }

  private async command(harness: string): Promise<string> {
    try {
      const profile = z.object({ cmd: z.string().min(1) }).safeParse(JSON.parse(await readFile(path.join(this.home, "harness", `${harness}.json`), "utf8")));
      return profile.success ? profile.data.cmd : harness;
    } catch {
      return harness;
    }
  }
}
