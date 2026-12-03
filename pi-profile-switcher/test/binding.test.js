import { test } from "node:test";
import assert from "node:assert/strict";
import { BINDING_REGISTRY_SYMBOL, readLiveProfileName } from "../lib/binding.js";

const registryFor = entries => ({ [BINDING_REGISTRY_SYMBOL]: new Map(entries) });

test("reads the profile bound to the live session", () => {
  const scope = registryFor([["session-1", { name: "router-rapido", origin: "user" }]]);

  assert.equal(readLiveProfileName("session-1", scope), "router-rapido");
});

test("returns undefined for a session without a binding", () => {
  const scope = registryFor([["session-1", { name: "router-rapido" }]]);

  assert.equal(readLiveProfileName("session-2", scope), undefined);
});

test("returns undefined when no gentle-pi binding registry exists", () => {
  assert.equal(readLiveProfileName("session-1", {}), undefined);
  assert.equal(readLiveProfileName("session-1", { [BINDING_REGISTRY_SYMBOL]: {} }), undefined);
});

test("returns undefined for a missing session id or a nameless binding", () => {
  const scope = registryFor([["session-1", { origin: "user" }], ["", { name: "x" }]]);

  assert.equal(readLiveProfileName(undefined, scope), undefined);
  assert.equal(readLiveProfileName("", scope), undefined);
  assert.equal(readLiveProfileName("session-1", scope), undefined);
});
