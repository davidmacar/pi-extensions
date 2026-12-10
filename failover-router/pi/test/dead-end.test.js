import { test } from "node:test";
import assert from "node:assert/strict";

import { lastAssistantMessage, resolveDeadEnd } from "../lib/dead-end.js";

const STREAM_FAILURE = {
  role: "assistant",
  provider: "subrouter-fxpayback",
  model: "gpt-6.2-sol",
  stopReason: "error",
  errorMessage: "upstream stream read failed before completion: http2: response body closed",
};

test("the real stream failure is a rotation the router should take over", () => {
  const verdict = resolveDeadEnd(STREAM_FAILURE);
  assert.equal(verdict.rotate, true);
  assert.equal(verdict.kind, "incomplete_stream");
  assert.equal(verdict.provider, "subrouter-fxpayback");
  assert.equal(verdict.id, "gpt-6.2-sol");
});

test("gateway no-available-channel errors are rotations the router should take over", () => {
  const verdict = resolveDeadEnd({
    ...STREAM_FAILURE,
    errorMessage:
      "分组 provider:fate86 下模型 gpt-6.2-sol 的可用渠道不存在（retry） (request id: fixture)",
  });
  assert.equal(verdict.rotate, true);
  assert.equal(verdict.kind, "channel_capability");
  assert.equal(verdict.provider, "subrouter-fxpayback");
  assert.equal(verdict.id, "gpt-6.2-sol");
});

test("gateway parameter diagnostics are rotations the router should take over", () => {
  const verdict = resolveDeadEnd({
    ...STREAM_FAILURE,
    errorMessage:
      "Error: 请求参数不正确，请检查请求体后重试。 原因：请求中存在目标接口不支持的字段、缺少必填字段，或 JSON 格式不完整。 解决方案：请按目标接口文档检查参数名、字段类型和 JSON 格式；移除不支持的参数后重试。 request_id: fixture",
  });
  assert.equal(verdict.rotate, true);
  assert.equal(verdict.kind, "channel_capability");
});

test("a request-shaped failure at the dead end is not rotated", () => {
  const verdict = resolveDeadEnd({
    ...STREAM_FAILURE,
    errorMessage: "400 context_length_exceeded: maximum context length is 1050000",
  });
  assert.equal(verdict.rotate, false);
  assert.equal(verdict.kind, "request_invalid");
});

test("an unknown failure at the dead end is not rotated", () => {
  const verdict = resolveDeadEnd({ ...STREAM_FAILURE, errorMessage: "weird sandbox thing" });
  assert.equal(verdict.rotate, false);
  assert.equal(verdict.kind, "unknown");
});

test("a completed or aborted response is not a dead end", () => {
  assert.equal(resolveDeadEnd({ ...STREAM_FAILURE, stopReason: "stop" }), undefined);
  assert.equal(resolveDeadEnd({ ...STREAM_FAILURE, stopReason: "aborted" }), undefined);
  assert.equal(resolveDeadEnd({ ...STREAM_FAILURE, role: "user" }), undefined);
});

test("a failure without a physical model identity is ignored", () => {
  assert.equal(resolveDeadEnd({ ...STREAM_FAILURE, model: undefined }), undefined);
  assert.equal(resolveDeadEnd({ ...STREAM_FAILURE, provider: "" }), undefined);
  assert.equal(resolveDeadEnd(null), undefined);
  assert.equal(resolveDeadEnd(undefined), undefined);
});

test("the last assistant message is the one that ended the run", () => {
  const messages = [
    { role: "user", content: "hi" },
    { role: "assistant", stopReason: "toolUse" },
    { role: "toolResult" },
    STREAM_FAILURE,
  ];
  assert.equal(lastAssistantMessage(messages), STREAM_FAILURE);
  assert.equal(lastAssistantMessage([{ role: "user" }]), undefined);
  assert.equal(lastAssistantMessage(undefined), undefined);
});
