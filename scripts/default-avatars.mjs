// Draws the built-in avatars and writes them as PNG data into client/piggery/default-avatars.ts.
// Run it with a Chromium: CHROME=/path/to/chrome node scripts/default-avatars.mjs [folder for the PNG files]
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile, copyFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const SIDE = 112;

const SKIN = {
  rose: ["#f0b3ad", "#d98a86", "#c26f70"],
  peach: ["#f3c7a2", "#dc9f78", "#bb7c58"],
  cream: ["#f1e2c8", "#d6bd97", "#a98c66"],
  lilac: ["#cfc2e8", "#a896cf", "#7f6cab"],
  mint: ["#b9dcc7", "#8abb9f", "#5f9378"],
  sky: ["#b7d0e6", "#88abca", "#5e82a5"],
  steel: ["#c6ced6", "#97a3ae", "#66727e"],
};

const INK = "#23262b";

const eyes = (kind = "dots") =>
  ({
    dots: `<circle cx="38" cy="50" r="3" fill="${INK}"/><circle cx="58" cy="50" r="3" fill="${INK}"/><circle cx="39" cy="49" r="1" fill="#fff"/><circle cx="59" cy="49" r="1" fill="#fff"/>`,
    calm: `<path d="M34 50q4 4 8 0M54 50q4 4 8 0" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
    happy: `<path d="M34 51q4-5 8 0M54 51q4-5 8 0" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
    none: "",
  })[kind];

const pig = ([skin, shade, deep], look) => `
  <path d="M24 44c-6-10-5-19-2-21 5-1 13 4 17 11zM72 44c6-10 5-19 2-21-5-1-13 4-17 11z" fill="${shade}"/>
  <path d="M27 40c-3-6-3-11-1-13 3 0 7 3 9 7zM69 40c3-6 3-11 1-13-3 0-7 3-9 7z" fill="${deep}" opacity=".55"/>
  <path d="M10 104c0-18 15-27 38-27s38 9 38 27z" fill="${shade}"/>
  <path d="M48 29c18 0 28 11 28 26S65 81 48 81 20 70 20 55s10-26 28-26z" fill="${skin}"/>
  <ellipse cx="48" cy="63" rx="13" ry="9.5" fill="${shade}"/><ellipse cx="43.5" cy="63" rx="2.2" ry="3.2" fill="${deep}"/><ellipse cx="52.5" cy="63" rx="2.2" ry="3.2" fill="${deep}"/>
  ${eyes(look)}`;

const robot = ([skin, shade, deep], face) => `
  <path d="M25 40l-3-17 16 8zM71 40l3-17-16 8z" fill="${shade}"/>
  <path d="M12 104c0-16 14-25 36-25s36 9 36 25z" fill="${shade}"/>
  <rect x="19" y="30" width="58" height="50" rx="15" fill="${skin}"/>
  <rect x="35" y="55" width="26" height="17" rx="7" fill="${shade}"/><circle cx="43" cy="63.5" r="2.6" fill="${deep}"/><circle cx="53" cy="63.5" r="2.6" fill="${deep}"/>
  ${face}`;

const led = (c) => `<rect x="28" y="40" width="40" height="12" rx="6" fill="${INK}"/><circle cx="38" cy="46" r="3" fill="${c}"/><circle cx="58" cy="46" r="3" fill="${c}"/>`;
const square = (c) => `<rect x="32" y="41" width="9" height="9" rx="2" fill="${INK}"/><rect x="55" y="41" width="9" height="9" rx="2" fill="${INK}"/><rect x="35" y="44" width="3" height="3" fill="${c}"/><rect x="58" y="44" width="3" height="3" fill="${c}"/>`;
const bar = (c) => `<rect x="27" y="40" width="42" height="11" rx="3" fill="${INK}"/><rect x="31" y="44" width="34" height="3" rx="1.5" fill="${c}"/>`;
const antenna = (c) => `<path d="M48 30V18" stroke="#66727e" stroke-width="3"/><circle cx="48" cy="15" r="4.5" fill="${c}"/>`;
const bolts = (c) => `<rect x="13" y="47" width="8" height="14" rx="3" fill="${c}"/><rect x="75" y="47" width="8" height="14" rx="3" fill="${c}"/>`;

const crown = (c, d) => `<path d="M29 33l-3-19 11 8 11-13 11 13 11-8-3 19c-12-4-26-4-38 0z" fill="${c}"/><path d="M29 33c12-4 26-4 38 0l-.8 4c-11-3.5-25.4-3.5-36.4 0z" fill="${d}"/><circle cx="48" cy="25" r="3" fill="${d}"/>`;
const captain = (c, band) => `<path d="M21 27c0-9 12-15 27-15s27 6 27 15c0 4-4 6-8 6H29c-4 0-8-2-8-6z" fill="${c}"/><path d="M28 30h40v7H28z" fill="${band}"/><path d="M25 38c14-5 32-5 46 0-6 5-40 5-46 0z" fill="${INK}"/><circle cx="48" cy="25" r="4" fill="#e9bf5c"/>`;
const topHat = (c, band) => `<path d="M33 10h30l-2 24H35z" fill="${c}"/><path d="M34.3 26h27.4l-.6 8H35z" fill="${band}"/><ellipse cx="48" cy="35" rx="25" ry="4.5" fill="${c}"/>`;
const tie = (c) => `<path d="M48 85l-11-6v13zM48 85l11-6v13z" fill="${c}"/><circle cx="48" cy="85.5" r="3.5" fill="${INK}"/>`;
const headset = (c) => `<path d="M20 53c0-20 12-29 28-29s28 9 28 29" fill="none" stroke="${INK}" stroke-width="5"/><rect x="13" y="47" width="11" height="18" rx="5" fill="${c}"/><rect x="72" y="47" width="11" height="18" rx="5" fill="${c}"/><path d="M78 64c0 9-8 12-17 12" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="60" cy="76" r="3.5" fill="${c}"/>`;
const cap = (c, d) => `<path d="M23 36c0-14 11-22 25-22s25 8 25 22z" fill="${c}"/><path d="M21 35h47c10 0 17 3 18 6-14-2-51-2-65-1z" fill="${d}"/><path d="M48 20l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#fff" opacity=".9"/>`;
const hardHat = (c, d) => `<path d="M22 37c0-15 11-24 26-24s26 9 26 24z" fill="${c}"/><path d="M42 13h12v24H42z" fill="${d}"/><rect x="16" y="35" width="64" height="6" rx="3" fill="${d}"/>`;
const beanie = (c, d) => `<path d="M23 38c0-16 11-25 25-25s25 9 25 25z" fill="${c}"/><rect x="20" y="33" width="56" height="9" rx="4.5" fill="${d}"/><circle cx="48" cy="12" r="5" fill="${d}"/>`;
const goggles = (c) => `<rect x="18" y="30" width="60" height="6" rx="3" fill="${INK}"/><circle cx="37" cy="33" r="9.5" fill="${INK}"/><circle cx="59" cy="33" r="9.5" fill="${INK}"/><circle cx="37" cy="33" r="6" fill="${c}"/><circle cx="59" cy="33" r="6" fill="${c}"/><path d="M34 31l4-3M56 31l4-3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`;
const pencil = (c) => `<g transform="translate(5 -9) rotate(-28 70 36)"><rect x="54" y="32" width="30" height="7" rx="1" fill="${c}"/><path d="M54 32v7l-8-3.5z" fill="#f1e2c8"/><path d="M49 34.2v2.6l-3-1.3z" fill="${INK}"/><rect x="82" y="32" width="6" height="7" rx="2" fill="#d98a86"/></g>`;
const glasses = (c) => `<circle cx="37" cy="50" r="9" fill="#fff" fill-opacity=".35" stroke="${c}" stroke-width="3"/><circle cx="59" cy="50" r="9" fill="#fff" fill-opacity=".35" stroke="${c}" stroke-width="3"/><path d="M46 49q2-2 4 0M28 48l-7-3M68 48l7-3" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
const monocle = (c) => `<circle cx="59" cy="50" r="9.5" fill="#fff" fill-opacity=".35" stroke="${c}" stroke-width="3"/><path d="M66 57c4 8 4 16 1 24" fill="none" stroke="${c}" stroke-width="2"/>`;
const grad = (c, d) => `<path d="M28 30h40v9c-12-4-28-4-40 0z" fill="${d}"/><path d="M48 12l34 13-34 13-34-13z" fill="${c}"/><path d="M76 27v13" stroke="#e9bf5c" stroke-width="2.5"/><circle cx="76" cy="42" r="3.5" fill="#e9bf5c"/>`;
const sleuth = (c, d) => `<path d="M25 36c0-15 10-23 23-23s23 8 23 23z" fill="${c}"/><path d="M13 39c6-7 20-9 35-9s29 2 35 9c-10 3-20 3-35 3s-25 0-35-3z" fill="${d}"/><path d="M30 27h36" stroke="${d}" stroke-width="4"/>`;
const shades = (c) => `<path d="M24 44h48v5c0 6-5 10-11 10s-10-4-11-9h-4c-1 5-5 9-11 9s-11-4-11-10z" fill="${INK}"/><path d="M29 48l6-1M55 48l6-1" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`;
const headphones = (c) => `<path d="M20 54c0-21 12-31 28-31s28 10 28 31" fill="none" stroke="${c}" stroke-width="6"/><rect x="12" y="47" width="13" height="21" rx="6.5" fill="${INK}"/><rect x="71" y="47" width="13" height="21" rx="6.5" fill="${INK}"/>`;
const astronaut = (c) => `<circle cx="48" cy="54" r="35" fill="#fff" fill-opacity=".16" stroke="#e8edf2" stroke-width="5"/><path d="M25 37c5-8 12-12 19-13" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".85"/><rect x="36" y="85" width="24" height="9" rx="4" fill="${c}"/>`;
const scarf = (c, d) => `<path d="M24 77c14 9 34 9 48 0l3 9c-16 9-38 9-54 0z" fill="${c}"/><path d="M61 84l12 4-3 14-12-3z" fill="${d}"/>`;

const S = SKIN;
export const PICTURES = {
  supervisor: [
    ["#4b3a5e", pig(S.rose, "calm") + crown("#f0c75e", "#cf9b38")],
    ["#2d4159", pig(S.peach, "dots") + captain("#f3f0e8", "#2f4a6b")],
    ["#5a3b3f", pig(S.cream, "dots") + topHat("#2b2d33", "#b84f4f") + tie("#b84f4f")],
    ["#2f4d49", pig(S.lilac, "happy") + crown("#e7ecef", "#a5b1ba")],
  ],
  lead: [
    ["#2f4766", pig(S.peach, "dots") + headset("#e9a04c")],
    ["#59414a", pig(S.rose, "happy") + cap("#4f86b8", "#33628e")],
    ["#30524a", pig(S.cream, "dots") + headset("#d9635f")],
    ["#4a4468", pig(S.sky, "calm") + cap("#d9635f", "#a94346")],
  ],
  peer: [
    ["#2e5257", pig(S.rose, "dots") + hardHat("#f0bd4f", "#cc9330")],
    ["#4d4336", pig(S.mint, "happy") + beanie("#c96f4a", "#e39a72")],
    ["#3b4a6b", pig(S.peach, "dots") + goggles("#7fc6d9")],
    ["#5a4038", pig(S.sky, "dots") + pencil("#f0bd4f")],
    ["#46405f", pig(S.cream, "happy") + hardHat("#e9edf0", "#b3bec7")],
    ["#2f4d3e", pig(S.lilac, "dots") + beanie("#4f7f6a", "#83b39d")],
    ["#573a45", pig(S.mint, "calm") + goggles("#f0a35e")],
    ["#2d4658", pig(S.rose, "happy") + pencil("#7fc6a5")],
  ],
  executor: [
    ["#5b4333", robot(S.steel, led("#7fe0c3")) + antenna("#e9a04c")],
    ["#2f4a5c", robot(S.rose, square("#ffe08a")) + bolts("#66727e")],
    ["#46405f", robot(S.sky, bar("#8fd8ff")) + antenna("#d9635f")],
    ["#33524a", robot(S.cream, led("#ff9d7a")) + bolts("#b98a4d")],
  ],
  advisor: [
    ["#3d4657", pig(S.cream, "dots") + glasses("#2f4a6b")],
    ["#54403a", pig(S.lilac, "dots") + monocle("#d9a93f")],
    ["#2f4f55", pig(S.peach, "calm") + grad("#2b2d33", "#3c4048")],
    ["#4d3d58", pig(S.mint, "dots") + sleuth("#a98352", "#7f5f38")],
  ],
  solo: [
    ["#3a5169", pig(S.rose, "none") + shades("#9fc4e6")],
    ["#5c4334", pig(S.cream, "happy") + headphones("#d9635f")],
    ["#262f4d", pig(S.peach, "dots") + astronaut("#d9635f")],
    ["#2f5247", pig(S.sky, "calm") + scarf("#e39a4f", "#c47c34")],
    ["#4a4468", pig(S.mint, "none") + shades("#f0bd4f")],
    ["#2e5257", pig(S.lilac, "happy") + headphones("#f0bd4f")],
    ["#573a45", pig(S.sky, "dots") + astronaut("#4f86b8")],
    ["#3d4657", pig(S.rose, "happy") + scarf("#5f9378", "#47735d")],
  ],
};

const svg = ([ground, art]) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 96 96"><rect width="96" height="96" fill="${ground}"/><g transform="translate(4.8 6.5) scale(.9)">${art}</g></svg>`;

async function draw(chrome, dir, name, picture) {
  const page = path.join(dir, `${name}.html`);
  const png = path.join(dir, `${name}.png`);
  await writeFile(page, `<!doctype html><body style="margin:0;overflow:hidden">${svg(picture)}</body>`);
  await run(chrome, ["--headless", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${path.join(dir, `profile-${name}`)}`, `--window-size=${SIDE},${SIDE}`, `--screenshot=${png}`, `file://${page}`]);
  return png;
}

const chrome = process.env.CHROME;
if (!chrome) {
  console.error("Set CHROME to a Chromium to draw with.");
  process.exit(1);
}
const dir = await mkdtemp(path.join(tmpdir(), "pigmonitor-avatars-"));
const names = Object.entries(PICTURES).flatMap(([group, list]) => list.map((picture, i) => ({ group, i, picture, name: `${group}-${i + 1}` })));
const drawn = {};
for (let at = 0; at < names.length; at += 6) await Promise.all(names.slice(at, at + 6).map(async ({ name, picture }) => (drawn[name] = await draw(chrome, dir, name, picture))));
const out = {};
for (const { group, name } of names) (out[group] ??= []).push(`data:image/png;base64,${(await readFile(drawn[name])).toString("base64")}`);
const lines = Object.entries(out).map(([group, list]) => `  ${group}: [\n${list.map((uri) => `    "${uri}",`).join("\n")}\n  ],`);
await writeFile(new URL("../client/piggery/default-avatars.ts", import.meta.url), `import type { AvatarGroupKey } from "../../shared/piggery/avatar.ts";\n\n// Drawn by scripts/default-avatars.mjs; do not edit by hand.\nexport const DEFAULT_AVATARS: Record<AvatarGroupKey, readonly string[]> = {\n${lines.join("\n")}\n};\n`);
if (process.argv[2]) {
  await mkdir(process.argv[2], { recursive: true });
  for (const { name } of names) await copyFile(drawn[name], path.join(process.argv[2], `${name}.png`));
}
await rm(dir, { recursive: true, force: true });
console.log(`${names.length} avatars, ${Math.round(Object.values(out).flat().join("").length / 1024)} KB`);
