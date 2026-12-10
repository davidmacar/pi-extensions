import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyFailure } from "../../common/classify.js";
import { classifyPiFailure } from "../lib/failure-classification.js";

const CHANNEL_AVAILABILITY_ERRORS = [
  "分组 provider:fate86 下模型 gpt-6.2-sol 的可用渠道不存在（retry） (request id: 20261210110753607263673vRQ5WiVr)",
  "当前分组 provider:fate86 下模型 gpt-6.2-sol 没有可用渠道",
  "分组 provider:fate86 下模型 gpt-6.2-sol 未找到可用渠道",
  "no available channel for model gpt-6.2-sol in group provider:fate86",
  "no channels available for model gpt-6.2-sol",
];

const GATEWAY_PARAMETER_ERRORS = [
  "Error: 请求参数不正确，请检查请求体后重试。 原因：请求中存在目标接口不支持的字段、缺少必填字段，或 JSON 格式不完整。 解决方案：请按目标接口文档检查参数名、字段类型和 JSON 格式；移除不支持的参数后重试。 request_id: 202612101258402444322058268d9d6epneJCC9",
  "请求参数不正确。原因：请求中存在目标接口不支持的字段、缺少必填字段，或 JSON 格式不完整。解决方案：移除不支持的参数后重试。",
  "请求参数错误，请检查请求体后重试。原因：目标接口不支持的字段或 JSON 格式不完整。",
];

test("Pi rotates on Chinese and English gateway channel-availability diagnostics", () => {
  for (const message of CHANNEL_AVAILABILITY_ERRORS) {
    const result = classifyPiFailure(message);
    assert.equal(result.rotate, true, message);
    assert.equal(result.kind, "channel_capability", message);
    assert.equal(result.annotate, true, message);
  }
});

test("Pi rotates on gateway parameter diagnostics tied to an unsupported channel interface", () => {
  for (const message of GATEWAY_PARAMETER_ERRORS) {
    const result = classifyPiFailure(message);
    assert.equal(result.rotate, true, message);
    assert.equal(result.kind, "channel_capability", message);
    assert.equal(result.annotate, true, message);
  }
});

test("Pi-only diagnostics leave the shared classifier unchanged", () => {
  for (const message of [...CHANNEL_AVAILABILITY_ERRORS, ...GATEWAY_PARAMETER_ERRORS]) {
    assert.equal(classifyFailure(message).rotate, false, message);
    assert.equal(classifyFailure(message).kind, "unknown", message);
  }
});

test("request-shaped failures retain precedence over Pi channel-availability matching", () => {
  const result = classifyPiFailure(
    "400 invalid_request_error: 分组 provider:fate86 下模型 gpt-6.2-sol 的可用渠道不存在; missing required field: messages",
  );
  assert.equal(result.rotate, false);
  assert.equal(result.kind, "request_invalid");
});

test("gateway parameter failover leaves ordinary localized request errors alone", () => {
  for (const message of [
    "请求参数错误：缺少必填字段 messages，请补充后重试。",
    "请求参数不正确：JSON 格式不完整，请修正请求体后重试。",
  ]) {
    assert.equal(classifyPiFailure(message).rotate, false, message);
    assert.equal(classifyPiFailure(message).kind, "unknown", message);
  }
});

test("recognized request errors override the gateway parameter envelope", () => {
  for (const reason of ["Invalid JSON in request body", "missing required field: messages", "context_length_exceeded"]) {
    const result = classifyPiFailure(`${GATEWAY_PARAMETER_ERRORS[0]} ${reason}`);
    assert.equal(result.rotate, false, reason);
    assert.equal(result.kind, "request_invalid", reason);
  }
});

test("generic retry wording remains unknown in the Pi classifier", () => {
  for (const message of ["请稍后重试", "请求处理过程中出现错误", "no available route"]) {
    assert.equal(classifyPiFailure(message).rotate, false, message);
    assert.equal(classifyPiFailure(message).kind, "unknown", message);
  }
});
