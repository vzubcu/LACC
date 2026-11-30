# LACC demonstration

The visual workflow is an **illustration**, not a recording of an AI agent and not evidence of token savings.

## Reproduce the CLI workflow

From a clean LACC checkout, with Node.js 22+ and Git:

```powershell
node demos/memory-recall.mjs
```

The script uses the actual bundled CLI in an isolated temporary Git repository.
It creates a synthetic tenant-isolation example, initializes memory, records a
source-backed fact, retrieves it in a separate CLI invocation, then modifies its
cited source and verifies that the old fact is no longer returned as trusted.
No model, API credentials, npm install, Bash or network is needed.
It deletes the disposable fixture on exit. The script does not record a real
agent session or make any usage-savings claim.

## Capture a genuine 20–30 second agent demonstration

1. Start a disposable project (not a customer repository); initialize LACC and add verified project facts.
2. In a fresh agent chat, ask about the relevant project architecture. Record the actual recall command, returned evidence and source verification.
3. If demonstrating task-end reconciliation, use an explicitly pinned integrated snapshot and label ML-1 validation-pending.
4. Record only the synthetic project and sanitized terminal. Do not display API keys, home-directory paths, customer code, private memory or raw session traces.
5. Export a short GIF or MP4 with captions showing what actually happened. Link it here after reviewing the recording. Do not present a scripted animation as real host evidence.

For the acceptance protocol and current limits, see [release status](RELEASE_STATUS.md).
