import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { emptyPriceCache, recordPrices } from "../../common/price-cache.js";
import { emptyCache, recordSample } from "../../common/speed-cache.js";
import btw from "../btw.js";

const virtual = (id, order, model) => ({
  provider: "router", id, order, chain: [`fixture-local/${model}`, `subrouter-fast/${model}`],
});
const sol = virtual("sol-rapido", "speed", "sol");
const deepseek = virtual("deepseek-rapido", "speed", "deepseek");
const cost = virtual("sol-barato", "cost", "cost-model");
const price = input_price => ({ input_price, price_currency: "CNY" });
const ref = model => `${model.provider}/${model.id}`;

function runtime(t) {
  const path = name => resolve("btw-test-fixtures", name);
  const env = {
    PI_FAILOVER_ROUTER_CONFIG: path("config.json"),
    PI_FAILOVER_ROUTER_SPEED_CACHE: path("speed.json"),
    PI_FAILOVER_ROUTER_PRICE_CACHE: path("price.json"),
    PI_FAILOVER_ROUTER_LOG: path("router.log"),
    PI_FAILOVER_ROUTER_NO_PATCHER: undefined,
    SUBROUTER_API_KEY: undefined,
    SUBROUTER_PRICE_CACHE_DIR: path("shared"),
  };
  const previous = Object.keys(env).map(key => [key, process.env[key]]);
  const setEnv = ([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  Object.entries(env).forEach(setEnv);
  t.after(() => {
    previous.forEach(setEnv);
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });

  const files = new Map();
  const writeFixture = (name, fixture) => files.set(path(name), JSON.stringify(fixture));
  const writeSpeed = (rows, at) => writeFixture("speed.json", rows.reduce(
    (cache, [model, speed]) => recordSample(cache, model, speed, at, 15_000), emptyCache(),
  ));
  const sharedCostFile = `shared/${createHash("sha256").update("cost-model").digest("hex")}.json`;
  const writePrices = (local, shared, at) => {
    writeFixture("price.json", recordPrices(emptyPriceCache(), { [cost.chain[0]]: price(local) }, at));
    writeFixture(sharedCostFile, recordPrices(emptyPriceCache(), { "fast/cost-model": price(shared) }, at));
  };
  writeFixture("config.json", { virtuals: [sol, deepseek, cost] });
  // Old probe samples are still usable for ordering but would be due in a parent.
  writeSpeed([[sol.chain[0], 10], [sol.chain[1], 30], [deepseek.chain[0], 15], [deepseek.chain[1], 40]], 1);
  writePrices(10, 2, 1);

  const sideEffects = [];
  const forbid = name => () => {
    sideEffects.push(name);
    throw new Error(`Unexpected child side effect: ${name}`);
  };
  const reads = [];
  t.mock.method(fs, "readFileSync", file => {
    reads.push(file);
    assert.ok(String(file).startsWith(`${path("")}/`), `unexpected read: ${file}`);
    if (!files.has(file)) throw Object.assign(new Error("fixture not found"), { code: "ENOENT" });
    return files.get(file);
  });
  for (const method of ["appendFileSync", "mkdirSync", "renameSync", "watch", "writeFileSync"]) {
    t.mock.method(fs, method, forbid(method));
  }
  t.mock.method(childProcess, "spawn", forbid("patch spawn"));
  syncBuiltinESMExports();
  for (const method of ["setInterval", "setTimeout", "fetch"]) {
    t.mock.method(globalThis, method, forbid(method));
  }

  const hooks = new Map();
  const routes = new Map();
  const models = new Map([sol, deepseek, cost].flatMap(def => def.chain.map(key => {
    const [provider, id] = key.split("/");
    return [key, { provider, id }];
  })));
  const ctx = {
    modelRegistry: {
      find: (provider, id) => models.get(`${provider}/${id}`),
      complete: forbid("measurement request"),
    },
    ui: { notify: forbid("card notification"), setStatus: forbid("status publication") },
  };
  btw({
    registerVirtualModel: def => routes.set(ref(def), def.route),
    on: (name, fn) => hooks.set(name, [...(hooks.get(name) ?? []), fn]),
    events: { emit: forbid("event publication") },
    subrouterFetch: forbid("marketplace fetch"),
  });
  const fire = (name, event) => (hooks.get(name) ?? []).map(fn => fn(event, ctx)).find(Boolean);
  const select = def => { ctx.model = { provider: def.provider, id: def.id }; };
  const dispatch = (reason, options) => routes.get(ref(ctx.model))({ reason, ...options }, ctx);
  return { select, dispatch, fire, models, writeSpeed, writePrices, routes, reads, sideEffects };
}

function failure({ model }, errorMessage, timestamp) {
  return { role: "assistant", provider: model.provider, model: model.id, stopReason: "error", errorMessage, timestamp };
}

test("BTW registers both fast virtual IDs and rotates through physical channels without background side effects", t => {
  const r = runtime(t);
  assert.deepEqual([...r.routes.keys()], ["router/sol-rapido", "router/deepseek-rapido", "router/sol-barato"]);
  r.select(sol);
  r.fire("session_start", {});
  r.fire("before_agent_start", {});
  const initial = r.dispatch("user");
  assert.equal(initial.model, r.models.get(sol.chain[1]));
  const transport = failure(initial, "status_code=499, upstream stream read failed before completion: http2: response body closed", 1);
  assert.notEqual(r.fire("message_end", { message: transport })?.errorMessage, undefined);
  const readsBeforeRetry = r.reads.length;
  const retry = r.dispatch("retry", { failed: { model: initial.model, message: transport }, state: initial.state });
  assert.equal(retry.model, r.models.get(sol.chain[0]));
  assert.equal(r.reads.length, readsBeforeRetry);

  r.select(deepseek);
  r.fire("before_agent_start", {});
  const first = r.dispatch("user");
  assert.equal(first.model, r.models.get(deepseek.chain[1]));
  const rejected = failure(first, "Invalid prompt: your prompt was flagged as potentially violating our usage policy.", 2);
  assert.equal(r.fire("message_end", { message: rejected }), undefined);
  r.fire("agent_end", { messages: [rejected] });
  const settle = { outcome: "error", entries: [] };
  const proposal = r.fire("agent_before_settle", settle);
  assert.equal(proposal?.continue, true);
  assert.equal(proposal.entries[0].customType, "failover-router.continue");
  assert.equal(r.fire("agent_before_settle", settle), undefined);
  const readsBeforeContinuation = r.reads.length;
  const rotated = r.dispatch("continuation", { state: first.state });
  assert.equal(rotated.model, r.models.get(deepseek.chain[0]));
  assert.equal(r.reads.length, readsBeforeContinuation);
  r.fire("session_shutdown", {});
  assert.deepEqual(r.sideEffects, []);
});

test("a new BTW prompt picks up parent speed and price snapshots without writing them", t => {
  const r = runtime(t);
  r.select(deepseek);
  r.fire("session_start", {});
  r.fire("before_agent_start", {});
  const first = r.dispatch("user");
  assert.equal(first.model, r.models.get(deepseek.chain[1]));
  // Simulate snapshots written by the parent while this child stays alive.
  r.writeSpeed([[deepseek.chain[0], 100], [deepseek.chain[1], 10]], 2);
  r.fire("before_agent_start", {});
  const next = r.dispatch("user", { state: first.state });
  assert.equal(next.model, r.models.get(deepseek.chain[0]));
  assert.deepEqual(next.state.order.map(step => step.model), deepseek.chain);

  r.select(cost);
  r.fire("before_agent_start", {});
  assert.equal(r.dispatch("user").model, r.models.get(cost.chain[1]));
  r.writePrices(1, 2, 3);
  r.fire("before_agent_start", {});
  assert.equal(r.dispatch("user").model, r.models.get(cost.chain[0]));
  r.writePrices(1, 0.5, 4);
  r.fire("before_agent_start", {});
  assert.equal(r.dispatch("user").model, r.models.get(cost.chain[1]));
  r.fire("session_shutdown", {});
  assert.deepEqual(r.sideEffects, []);
});
