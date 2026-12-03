import { test } from "node:test";
import assert from "node:assert/strict";
import { parseProfiles, readProfilesFile } from "../lib/profiles-file.js";

const savedProfiles = {
  kind: "gentle-pi.agent_model_profiles",
  version: 1,
  active: "router-rapido",
  profiles: {
    default: { orchestrator: { model: "a" } },
    "router-barato": { orchestrator: { model: "b" } },
    "router-rapido": { orchestrator: { model: "c" } },
  },
};

test("returns profile names in file order with the saved active profile", () => {
  const snapshot = readProfilesFile(() => JSON.stringify(savedProfiles), "/tmp/profiles.json");

  assert.deepEqual(snapshot.profiles, ["default", "router-barato", "router-rapido"]);
  assert.equal(snapshot.active, "router-rapido");
  assert.equal(snapshot.error, undefined);
});

test("reports a missing profiles file without throwing", () => {
  const snapshot = readProfilesFile(() => {
    const error = new Error("ENOENT: no such file or directory");
    error.code = "ENOENT";
    throw error;
  }, "/tmp/profiles.json");

  assert.deepEqual(snapshot.profiles, []);
  assert.equal(snapshot.active, undefined);
  assert.equal(snapshot.error, "missing");
});

test("reports unreadable JSON without throwing", () => {
  const snapshot = readProfilesFile(() => "{ not json", "/tmp/profiles.json");

  assert.deepEqual(snapshot.profiles, []);
  assert.equal(snapshot.error, "unreadable");
});

test("rejects a file whose kind is not the gentle-pi profiles kind", () => {
  const snapshot = readProfilesFile(
    () => JSON.stringify({ kind: "pi.agent_model_routing", version: 1, profiles: { x: {} } }),
    "/tmp/profiles.json",
  );

  assert.deepEqual(snapshot.profiles, []);
  assert.equal(snapshot.error, "unsupported");
});

test("parses only object entries with non-blank names", () => {
  const parsed = parseProfiles({
    kind: "gentle-pi.agent_model_profiles",
    version: 1,
    active: "  ",
    profiles: { default: {}, "": {}, blank: "not-an-object", second: { orchestrator: {} } },
  });

  assert.deepEqual(parsed.profiles, ["default", "second"]);
  assert.equal(parsed.active, undefined);
});
