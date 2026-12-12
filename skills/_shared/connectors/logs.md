# Logs connector contract (not active)

`logs` defaults to `null`. A configured selector identifies a prospective backend only: Phase 5 exposes no runtime, auth probe beyond environment presence, log query, command, or live integration.

| Read-only operation | Inputs | Result |
|---|---|---|
| `errors-since` | explicit service, environment, start/end, limit | bounded page of redacted errors, continuation when present |
| `tail` | explicit service, environment, duration and max events | bounded stream of redacted events, cancellable by caller |
| `query` | explicit service, environment, time range, filter, limit | bounded page and continuation; no write-capable query |
| `trace-request` | explicit service, environment, time range, request/trace ID, limit | bounded correlated events/spans with redacted metadata |

An implementation must verify authorization for the destination and allow only read-only operations. Missing prerequisites, unsupported queries, timeout, or partial results are explicit outcomes, not an empty log. Redact credentials and sensitive request data at the adapter boundary. No backend fallback or queries from configuration.
