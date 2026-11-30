# Security boundary — foundation only

No host probing by launching CLI processes, environment credential enumeration, network, subprocess execution, file writes, arbitrary JavaScript or dependency installation. Explicit local manifest is untrusted data; the CLI does not grant any capability. The caller must already have permission to read supplied files.

Do not use manifests as proof of permissions, trusted connector identity or sandbox availability. No privacy gateway yet; do not send raw sensitive tool results into LTE. Error messages deliberately omit input contents and paths. No telemetry. Native and full adversarial acceptance pending.

LTE-02 accepts explicit project-local tool metadata only. Catalog digests are not signatures or authorization. Names and descriptions are untrusted, schemas may contain sensitive defaults or instructions; descriptions and full schemas are disclosed only when requested. Do not import raw credentials. No tool connection or reference resolution. Duplicate keys refused. Full privacy gateway and JSON Schema validation remain planned.
