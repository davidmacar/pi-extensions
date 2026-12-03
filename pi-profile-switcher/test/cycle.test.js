import { test } from "node:test";
import assert from "node:assert/strict";
import { nextProfile } from "../lib/cycle.js";

const profiles = ["default", "router-barato", "router-rapido", "uncensored"];

test("advances to the next profile in file order", () => {
  assert.equal(nextProfile(profiles, "default"), "router-barato");
  assert.equal(nextProfile(profiles, "router-barato"), "router-rapido");
});

test("wraps from the last profile back to the first", () => {
  assert.equal(nextProfile(profiles, "uncensored"), "default");
});

test("starts at the first profile when the current one is unknown", () => {
  assert.equal(nextProfile(profiles, "deleted-profile"), "default");
  assert.equal(nextProfile(profiles, undefined), "default");
});

test("returns undefined when no profile is saved", () => {
  assert.equal(nextProfile([], "default"), undefined);
  assert.equal(nextProfile(undefined, "default"), undefined);
});

test("ignores blank entries in the list", () => {
  assert.equal(nextProfile(["", "default", "   ", "router-rapido"], "default"), "router-rapido");
});
