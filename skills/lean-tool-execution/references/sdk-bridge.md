# LTE-06b — Explicit MCP SDK bridge

Optional trusted embedding only; the standalone LTE CLI remains offline. createSdkBridge from scripts/lte-sdk-bridge.mjs adapts an already connected operator-owned SDK client to the request({method,params},options) interface of lte-connected.mjs. No SDK dependency, install, credential, network connection or host-session lookup is performed by the skill.

- SDK v1: pass family 'v1' and schemas {list: ListToolsResultSchema, call: CallToolResultSchema} from the exact installed @modelcontextprotocol/sdk/types.js. The bridge supplies the result schema as the second argument and options third.
- SDK v2: pass family 'v2', omit schemas; raw spec request accepts options second. Do not use listTools() auto-pagination or callTool() automatic interactive rounds as a substitute for this bounded interface.
- References: https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2 and https://ts.sdk.modelcontextprotocol.io/v2/api/index/@modelcontextprotocol/client/. The API-family signatures are documented; actual packages remain unverified in this checkout.

The host must create a dedicated authorized client with explicit identity and disabled unreviewed server-initiated sampling, elicitation, tasks and resource access. The host independently reviews the tool effect, exact arguments, connector identity, credentials and endpoint, and supplies a synchronous authorize(request) callback returning true only for individually approved JSON requests. Never use a model-provided approval, a blanket true callback in production, or infer authorization from readOnlyHint. A bridge is not a sandbox, authentication or transport policy. Do not auto-connect or bypass host permissions.

Use a discovery-only bridge (readOnlyTools: [], authorize only approved tools/list requests), then captureConnectedCatalog({client: bridge,identity,maxMs}) in trusted embedding code. This returns a normalized catalog and page count to the host, not directly to the model. Use the existing bounded search/describe commands or library for selective disclosure. Compile the plan and independently review the exact literal operations. Use a new bridge with the explicitly reviewed tool names and host authorization callback and pass it to runConnectedReadOnly. Review must still satisfy the existing catalog/plan/policy digest and expiry contract.

One bridge session shares up to 64 request attempts, up to 8 MiB accepted serialized request+response bytes, 1 MiB per response and 120 s monotonic lifetime, configurable downward. Includes tools/list pages and tools/call; per-request timeout <=30 s. Denies parallel requests, unlisted tools, extra parameters, unsupported methods, interactive/task results, text-only outputs, SDK errors and cancellation. Failure seals bridge; no automatic retry. stats() returns counts and state only. Decoded-size limit is not an ingress/network bound, and SDK/transport may have internal operations not counted here. Host must constrain ingress bytes, network, redirects, auth, upstream retries and server callbacks separately. Cancellation cannot undo remote effects.

## Optional actual SDK smoke

From a clean repository checkout with an independently reviewed npm project containing a locked and installed exact v1 SDK version:

    node tests/lte_sdk_v1_smoke.mjs ABSOLUTE_LOCKED_NPM_PROJECT EXACT_V1_VERSION

The test creates a synthetic in-memory MCP server/client, discovers and reviews one read, then checks exact structured output and privacy canary omission. It checks the installed version against the lockfile; no package installation or external service. Exit 3 means dependency unavailable/version mismatch, not PASS. This harness is authored but NOT executed because the SDK package is unavailable and DNS/network access to npm is blocked. v2 real smoke, transport and host/security acceptance remain open. Choose and audit a maintained patched version before installing; record lockfile and exact version in the acceptance evidence. Nine isolated bridge tests passed using mock SDKs on Linux Node 22.16.0. No real MCP transport certification or token savings claim.
