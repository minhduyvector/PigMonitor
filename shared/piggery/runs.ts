import { z } from "zod";

// What `piggery ps --view` leaves out of an agent's row and `ps --json` has: its model in full, how hard it thinks, and whether piggery runs it without a window.
export const Run = z.object({ model: z.string().optional(), thinking: z.string().optional(), headless: z.boolean().optional() });

export type Run = z.infer<typeof Run>;

export type Runs = Record<string, Run>;

const Participant = z.object({ id: z.string(), model: z.string().optional(), thinking: z.string().optional(), headless: z.boolean().optional() });

const Team = z.object({ members: z.array(z.unknown()).nullish() });

const PsJson = z.object({ teams: z.array(Team).nullish(), closed: z.array(Team).nullish(), solos: z.array(z.unknown()).nullish() });

export function runsOf(doc: unknown): Runs {
  const ps = PsJson.safeParse(doc);
  if (!ps.success) return {};
  const { teams, closed, solos } = ps.data;
  const out: Runs = {};
  for (const one of [...[...(teams ?? []), ...(closed ?? [])].flatMap((team) => team.members ?? []), ...(solos ?? [])]) {
    const read = Participant.safeParse(one);
    if (!read.success) continue;
    const { id, model, thinking, headless } = read.data;
    out[id] = { ...(model ? { model } : {}), ...(thinking ? { thinking } : {}), ...(headless === undefined ? {} : { headless }) };
  }
  return out;
}
