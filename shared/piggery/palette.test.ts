import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PALETTE, exportPalette, importPalette, mergePalette, resetPalette, resetPaletteValue, setPaletteValue, valueError, withAlpha } from "./palette.ts";

test("the defaults colour states and roles, and nothing else", () => {
  assert.deepEqual(Object.keys(DEFAULT_PALETTE), ["working", "waiting", "idle", "gone", "supervisor", "lead", "peer", "executor", "advisor", "mail"]);
  for (const [key, value] of Object.entries(DEFAULT_PALETTE)) assert.equal(valueError(key as keyof typeof DEFAULT_PALETTE, value), null, key);
});

test("hex in three forms and theme tokens are accepted, anything else is rejected", () => {
  for (const value of ["#abc", "#aabbcc", "#aabbcc80", "accent", "statusDanger"]) assert.equal(valueError("peer", value), null, value);
  for (const value of ["", "red", "#abcd", "#gggggg", "rgb(1,2,3)", "Accent"]) assert.notEqual(valueError("peer", value), null, value);
});

test("overrides merge over the defaults and invalid stored values fall back to the default", () => {
  const merged = mergePalette({ working: "#00ff00", peer: "nope", lead: 7, unknown: "#fff" });
  assert.equal(merged.working, "#00ff00");
  assert.equal(merged.peer, DEFAULT_PALETTE.peer);
  assert.equal(merged.lead, DEFAULT_PALETTE.lead);
  assert.equal(merged.gone, DEFAULT_PALETTE.gone);
  assert.deepEqual(mergePalette(undefined), DEFAULT_PALETTE);
});

test("setting refuses invalid values, and a value equal to its default or a reset removes the override", () => {
  const set = setPaletteValue({}, "peer", " #123456 ");
  assert.deepEqual(set, { ok: true, overrides: { peer: "#123456" } });
  assert.equal(setPaletteValue({ peer: "#123456" }, "peer", "blue").ok, false);
  assert.deepEqual(setPaletteValue({ peer: "#123456" }, "peer", DEFAULT_PALETTE.peer), { ok: true, overrides: {} });
  assert.deepEqual(resetPaletteValue({ peer: "#123456", lead: "#000" }, "peer"), { lead: "#000" });
  assert.deepEqual(resetPalette(), {});
});

test("a palette copied from an older version is read without the keys that are gone", () => {
  assert.deepEqual(importPalette('{"working":"#00ff00","mailHeld":"#e07d5e","team":"#74c3d9","teamHues":"#111, #222"}'), { ok: true, overrides: { working: "#00ff00" } });
});

test("an exported palette imports back to the same colours, and bad JSON is refused", () => {
  const overrides = { working: "#00ff00", lead: "#123456" };
  const back = importPalette(exportPalette(overrides));
  if (!back.ok) return assert.fail(back.error);
  assert.deepEqual(mergePalette(back.overrides), mergePalette(overrides));
  assert.deepEqual(back.overrides, overrides);
  for (const bad of ["not json", "[]", "null", '{"wroking":"#fff"}', '{"peer":5}', '{"peer":"blue"}']) assert.equal(importPalette(bad).ok, false, bad);
});

test("fills keep their alpha for every accepted colour form", () => {
  assert.equal(withAlpha("#a78bfa", "22"), "#a78bfa22");
  assert.equal(withAlpha("#abc", "88"), "#aabbcc88");
  assert.equal(withAlpha("#aabbcc80", "ff"), "#aabbcc80");
  assert.equal(withAlpha("#aabbccff", "80"), "#aabbcc80");
  assert.equal(withAlpha("rgb(10, 20, 30)", "80"), "rgba(10, 20, 30, 0.502)");
  assert.equal(withAlpha("rgba(10,20,30,0.5)", "ff"), "rgba(10, 20, 30, 0.5)");
});
