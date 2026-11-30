# Security policy

LACC is local-first agent tooling, not a certified security or compliance product.

## Reporting a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/vzubcu/LACC/security/advisories/new) if it is available. Do not publish exploitation instructions, credentials, private code, real memory files or raw session logs in public issues. If private reporting is unavailable, open a minimal [contact request](https://github.com/vzubcu/LACC/issues/new) without vulnerability details and ask the maintainer for a private channel.

Include the affected skill, exact commit or version, operating system, runtime versions, a minimal synthetic reproduction, expected/actual behavior and potential impact. Sanitize all evidence. Do not test against other people's repositories or systems without authorization.

## Supported channels

| Channel | Policy |
|---|---|
| `main` | Public distribution; security reports are welcome |
| `develop` | Experimental; report regressions with an exact commit |
| Older snapshots | Upgrade to a reviewed current snapshot where possible |

There is no guaranteed response or remediation SLA. Maintainers will assess reports according to impact and available capacity. Coordinate disclosure before publishing details.

## Safe deployment

Review agent permissions, Git ignore rules, source-backed memory, dependency installation and data sharing. LACC's core does not require an external memory server, but the host agent and installer can communicate with their providers. Do not store secrets, personal data or confidential logs in shared memory. Treat remembered claims as evidence requiring review, not authority. Use the [memory and safety guide](docs/MEMORY_GUIDE.md) and [release status](docs/RELEASE_STATUS.md).
