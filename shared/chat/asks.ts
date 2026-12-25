export interface Ask {
  verb: string;
  what?: string;
}

interface Request {
  name: string;
  kind: string;
  title?: string;
  input?: unknown;
  detail?: unknown;
}

function wordOf(from: unknown, ...keys: string[]): string | undefined {
  if (typeof from !== "object" || from === null) return undefined;
  for (const key of keys) {
    const value = (from as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim() !== "") return value.trim().split("\n")[0];
  }
  return undefined;
}

// What an agent open in Paseo waits for, in a few words: the first line of its command, the file it wants to change, or the tool it asked for.
export function askOf(request: Request | undefined): Ask | null {
  if (!request) return null;
  if (request.kind === "question") return { verb: "asks you a question" };
  if (request.kind === "plan") return { verb: "has a plan for you to read" };
  const command = wordOf(request.detail, "command") ?? wordOf(request.input, "command", "cmd");
  if (command) return { verb: "wants to run", what: command };
  const file = wordOf(request.detail, "filePath") ?? wordOf(request.input, "file_path", "path");
  if (file) return { verb: "wants to change", what: file };
  const url = wordOf(request.detail, "url") ?? wordOf(request.input, "url");
  if (url) return { verb: "wants to open", what: url };
  return { verb: "wants to use", what: request.title?.trim() || request.name };
}
