# Failure classification and gateway errors

The router decides whether to try another configured channel from the raw error text, not only from Pi's error category. This document records the rule for one provider response and what it does—and does not—mean.

## Reported response

The response reported by the user was:

> 当前请求未成功。 原因：请求处理过程中出现未归类错误。 解决方案：请稍后重试；如果问题持续，请带 request_id 联系客服排查。
> request_id: 202611211239031829861288268d9d6npAmIEqM

The router classifies the paired phrases `当前请求未成功` and `未归类错误` as `upstream_unclassified`. The request ID is not part of the matching rule, so every occurrence can be recognized. The exact phrase pair is required; generic Chinese text such as `请稍后重试` alone is insufficient.

## Routing behavior

`upstream_unclassified` is rotatable and uses the transient channel cooldown: two minutes for the first consecutive failure, doubling up to thirty minutes. It is also annotated for Pi's native retry path. If Pi terminates the run without retrying, the router's existing terminal takeover path uses the same classification to advance to another eligible channel.

The existing recovery budget remains in force: at most four complete passes per failure episode (the initial pass plus three repeats). If no eligible candidate remains or the budget is exhausted, the router stops and preserves the provider error.

## Safety boundary

The error text says the provider could not classify a request-processing failure; it does not prove by itself that the failure is channel-owned in every context. Accordingly, the rule matches only the paired provider-envelope phrases, not broad advice like “retry later.” The classifier's request-shaped checks run before provider rules, so recognized context-length, malformed-request, and missing-field failures still do not rotate, even if the envelope is also present.

The rule is deliberately last among provider classifications. More specific transport, quota, authentication, timeout, moderation, or provider-unavailable matches retain their existing kinds and cooldowns. A prompt which matches neither this envelope nor another known rule remains `unknown` and does not rotate.

## English upstream request failure

The later session reported this response:

> Error: upstream error: do request failed (request id: 20261121143209442001439RP9kQHsq)

The session evidence showed this assistant failure on `subrouter-lingai/deepseek-v4.1-flash-1017`, selected through `router/deepseek-rapido`, with zero output tokens and about 24 seconds of duration. The decision log contained no `failure recorded`, `taking over`, or `not recovering` entry for that turn. Before this rule, the classifier returned `unknown`, so the chain did not advance. The same envelope also appeared in an earlier session through another provider, supporting treatment as a transient upstream/channel failure rather than a request-specific defect.

The paired phrases `upstream error` and `do request failed` are classified as `upstream_request_failed`. The request ID is ignored. This kind is rotatable, receives the normal transient cooldown, is annotated for Pi's native retry path, and uses the existing terminal takeover when Pi abandons the run. The rule does not match `do request failed` or `upstream error` by itself.

As with the Chinese envelope, request-shaped checks run first and more specific transport, authentication, quota, timeout, or provider-unavailable rules retain their own classifications when present.

## Bare OpenAI-compatible gateway error

Some SubRouter channels discard the original gateway envelope and leave Pi only:

> Error: openai_error

The same gateway can also preserve a wrapper such as:

> 400: {"message":"openai_error","type":"bad_response_status_code","param":"","code":"bad_response_status_code"}

Both forms are classified as `upstream_openai_error`. This is a rotatable upstream/provider failure, so the router records the failed channel, annotates the message when Pi's native retry path needs the marker, and continues through the configured chain. The rule is intentionally placed after request-shaped checks: an error that also contains a recognized context-length, malformed-request, or missing-field failure remains non-rotatable.

## Gateway reports no channel for the selected model

A gateway may reject a model before it reaches any upstream channel when its configured group has no matching route. For example:

> 分组 provider:fate86 下模型 gpt-6.2-sol 的可用渠道不存在（retry） (request id: 20261210110753607263673vRQ5WiVr)

The Pi router classifies this and equivalent availability diagnostics such as `没有可用渠道`, `未找到可用渠道`, and `no available channel` as `channel_capability`. The failed physical channel is cooled down and Pi advances to the next eligible channel in the configured chain, subject to the existing bounded recovery budget. This Pi-specific handling does not alter the shared classifier used by the OpenCode gateway. It also does not repair the gateway's group configuration; it prevents that channel's unavailable route from blocking Pi's remaining chain. The request ID and model/group names are not required for classification.

As elsewhere, request-shaped failures are checked first. If the same error also identifies a malformed request, missing field, or context-length problem, it remains non-rotatable rather than retrying the same invalid request across providers.

## Gateway reports an unsupported request parameter

The gateway may also wrap a channel/protocol mismatch as a Chinese bad-parameter diagnostic:

> 请求参数不正确，请检查请求体后重试。 原因：请求中存在目标接口不支持的字段、缺少必填字段，或 JSON 格式不完整。 解决方案：请按目标接口文档检查参数名、字段类型和 JSON 格式；移除不支持的参数后重试。 request_id: …

The Pi-specific classifier rotates this envelope when it contains the gateway's parameter-error wording, a cause identifying unsupported fields, missing required fields, or incomplete JSON, and solution/retry wording. It is intentionally not a general rule for arbitrary malformed JSON or missing fields: those errors remain non-rotatable because another channel would receive the same invalid request. The matching is local to Pi and does not change OpenCode's shared classifier behavior.

## Implementation and verification

- Shared classifier rules and rotatable kinds: `common/classify.js`; Pi-specific availability handling: `pi/lib/failure-classification.js`.
- Classification examples and safety-boundary tests: `pi/test/classify.test.js`, for the documented gateway forms.
- Retry annotation and terminal-takeover coverage: `pi/test/router.test.js`.
- Run the extension suite from this directory with `npm test`.

These behaviors are based on user-reported responses, the local session/log evidence described above, and local automated tests; no live provider request or independent provider diagnosis was performed.
