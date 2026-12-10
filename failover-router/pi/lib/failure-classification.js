import { classifyFailure } from "../../common/classify.js";

const NO_CHANNEL_AVAILABLE =
  /(?:无|没有|不存在|未找到)\s*可用(?:的)?渠道|可用(?:的)?渠道(?:不存在|不可用|未找到)|\bno available channels?\b|\bno channels? (?:available|found)\b/i;

// Some gateways describe a channel/protocol mismatch as a bad request. Keep
// this narrower than generic invalid-JSON or missing-field errors: the full
// envelope must identify the gateway's cause and solution sections as well as
// an unsupported/required-field/incomplete-JSON cause.
const GATEWAY_PARAMETER_CAUSE = /目标接口不支持的字段|不支持的字段|缺少必填字段|JSON\s*格式不完整/i;
const GATEWAY_PARAMETER_ENVELOPE = /原因\s*[:：]|解决方案\s*[:：]/i;
const GATEWAY_PARAMETER_RETRY = /解决方案\s*[:：]|请检查请求体后重试|重试/i;

function isGatewayParameterDiagnostic(text) {
  return (
    /请求参数(?:不正确|错误)/i.test(text) &&
    GATEWAY_PARAMETER_CAUSE.test(text) &&
    GATEWAY_PARAMETER_ENVELOPE.test(text) &&
    GATEWAY_PARAMETER_RETRY.test(text)
  );
}

/**
 * Pi-specific provider diagnostics that another channel can recover from.
 * Shared classifier results keep precedence for request and transport failures.
 *
 * @param {unknown} errorMessage
 */
export function classifyPiFailure(errorMessage) {
  const verdict = classifyFailure(errorMessage);
  if (verdict.kind !== "unknown") return verdict;
  if (
    typeof errorMessage === "string" &&
    (NO_CHANNEL_AVAILABLE.test(errorMessage) || isGatewayParameterDiagnostic(errorMessage))
  ) {
    return {
      rotate: true,
      kind: "channel_capability",
      reason: "matched channel_capability",
      annotate: true,
    };
  }
  return verdict;
}
