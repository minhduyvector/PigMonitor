import { taskWords, type Row, type Task } from "../../shared/piggery/view.ts";

// piggery's own word for a state, without its mark, and in the words of the person who watches.
export function stateWord(row: Pick<Row, "status" | "state_text">): string {
  if (row.status === "waiting") return "needs you";
  const word = row.state_text.replace(/^[^\p{L}]+/u, "");
  return word === "gone" || word === "" ? (row.status === "gone" ? "exited" : row.status) : word;
}

export function stateLine(row: Pick<Row, "status" | "state_text" | "since">): string {
  return row.since ? `${stateWord(row)} ${row.since}` : stateWord(row);
}

export function modelWord(model: string | undefined): string {
  const word = model?.split("/").pop() ?? "";
  return word === "-" ? "" : word;
}

export function doingOf(task: Task | undefined): string {
  return task ? taskWords(task.title) : "";
}

export function workingWords(rows: readonly Pick<Row, "status">[]): string {
  const live = rows.filter((r) => r.status !== "gone");
  const waiting = live.filter((r) => r.status === "waiting").length;
  const working = live.filter((r) => r.status === "working").length;
  if (live.length === 0) return "all exited";
  const words = working === 0 && waiting === 0 ? (live.length === 1 ? "idle" : "all idle") : `${working} of ${live.length} working`;
  return waiting > 0 ? `${words}, ${waiting} ${waiting === 1 ? "needs" : "need"} you` : words;
}

// piggery prints a context as "84.2k" or "1.2M".
export function tokensOf(ctx: string | undefined): number | null {
  const read = /^([\d.]+)([kM]?)$/.exec(ctx?.trim() ?? "");
  if (!read) return null;
  const n = Number.parseFloat(read[1]) * (read[2] === "M" ? 1_000_000 : read[2] === "k" ? 1000 : 1);
  return Number.isFinite(n) ? n : null;
}

// The context a model has, when every provider that runs it agrees.
export function contextOf(models: readonly { id: string; context?: number }[] | null, model: string): number | null {
  if (!models || !model) return null;
  const same = models.filter((m) => m.id === model || (!model.includes("/") && modelWord(m.id) === model));
  const sizes = new Set(same.map((m) => m.context));
  const [size] = sizes;
  return sizes.size === 1 && size ? size : null;
}
