import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SERVICE_CHANNEL,
  SERVICE_SCHEMA,
  describeApplyResult,
  discoverProfilesService,
} from "../lib/service.js";

const makeService = (overrides = {}) => ({
  schema: SERVICE_SCHEMA,
  apply: async () => ({ status: "applied", notes: [] }),
  dispose() {},
  ...overrides,
});

test("discovers a shape-valid profiles service on the documented channel", async () => {
  const offered = makeService();
  const events = {
    emit(channel, payload) {
      assert.equal(channel, SERVICE_CHANNEL);
      payload.respond(offered);
    },
  };

  const found = await discoverProfilesService({ events, context: {}, timeoutMs: 5 });

  assert.equal(found, offered);
});

test("resolves undefined when no extension answers", async () => {
  const events = { emit() {} };

  const found = await discoverProfilesService({ events, context: {}, timeoutMs: 5 });

  assert.equal(found, undefined);
});

test("ignores a responder whose schema or shape is wrong", async () => {
  const events = {
    emit(channel, payload) {
      payload.respond({ schema: "other/v1", apply() {}, dispose() {} });
      payload.respond({ schema: SERVICE_SCHEMA, dispose() {} });
    },
  };

  const found = await discoverProfilesService({ events, context: {}, timeoutMs: 5 });

  assert.equal(found, undefined);
});

test("resolves undefined when emit throws", async () => {
  const events = {
    emit() {
      throw new Error("no event bus");
    },
  };

  const found = await discoverProfilesService({ events, context: {}, timeoutMs: 5 });

  assert.equal(found, undefined);
});

test("disposes services that answer after the first valid one", async () => {
  let disposed = 0;
  const first = makeService();
  const late = makeService({ dispose: () => { disposed += 1; } });
  const events = { emit(channel, payload) { payload.respond(first); payload.respond(late); } };

  const found = await discoverProfilesService({ events, context: {}, timeoutMs: 5 });

  assert.equal(found, first);
  assert.equal(disposed, 1);
});

test("reports an applied profile as an info notice", () => {
  assert.deepEqual(describeApplyResult("router-rapido", { status: "applied", notes: [] }), {
    level: "info",
    text: "Session profile: router-rapido",
  });
});

test("reports gentle-pi's own note when a profile is not applied", () => {
  assert.deepEqual(
    describeApplyResult("router-rapido", {
      status: "not_applied",
      notes: [{ level: "warning", text: "Session profile authority is unavailable." }],
    }),
    { level: "warning", text: "Profile router-rapido was not applied: Session profile authority is unavailable." },
  );
  assert.deepEqual(describeApplyResult("router-rapido", { status: "not_applied", notes: [] }), {
    level: "warning",
    text: "Profile router-rapido was not applied",
  });
});

test("reports an unknown saved profile", () => {
  assert.deepEqual(describeApplyResult("ghost", { status: "unknown_profile" }), {
    level: "warning",
    text: "Profile ghost is not saved in gentle-ai profiles",
  });
});

test("reports a busy apply and a confirmation requirement", () => {
  assert.deepEqual(describeApplyResult("router-rapido", { status: "busy" }), {
    level: "warning",
    text: "Another gentle-ai profile change is in progress; try again",
  });
  assert.deepEqual(
    describeApplyResult("router-rapido", { status: "confirmation_required", title: "t", message: "m", confirmation: "c" }),
    { level: "warning", text: "gentle-ai requires confirmation for router-rapido; open /gentle:profiles" },
  );
});

test("reports a missing service as an error", () => {
  assert.deepEqual(describeApplyResult("router-rapido", undefined), {
    level: "error",
    text: "gentle-ai profiles service is unavailable; is gentle-pi loaded?",
  });
});
