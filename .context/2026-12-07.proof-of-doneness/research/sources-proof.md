# Sources consulted 2026-12-07

- [Upstream README](https://github.com/tym83/agent-proof/blob/b32fffba03c160817285a0df5601d7257b0b3134/README.md): goals and strict versus advisory adoption.
- [Stop hook](https://github.com/tym83/agent-proof/blob/b32fffba03c160817285a0df5601d7257b0b3134/plugin/hooks/stop.sh): `max_blocks=3`; infrastructure path says “Stopping is allowed; CI repeats the check.”
- [Acceptance workflow](https://github.com/tym83/agent-proof/blob/b32fffba03c160817285a0df5601d7257b0b3134/.github/workflows/acceptance.yml): verifies released CLI, passes base/head and PR to verdict, and requires head.json when the Go artifact is requested.
- [Claude Code Stop reference](https://code.claude.com/docs/en/hooks#stop): a blocking decision requests continuation; interruptions and API errors are different from normal stops.
- Buck: `skills/b-build/SKILL.md:354–364`, `extensions/buck-loop/acceptance-stamp.ts:43–80`, `extensions/buck-loop/phase-completion.ts:22–31,111–123`, `skills/b-review/SKILL.md:124–127`, `skills/b-full-orchestration/references/run.md:13–35`.
- Historical fixture: `.context/2026-11-23.full-orchestration-review/verify-fixture-exercise.md:29–39`. Local skill references `verify-before-complete` and `verify-before-citing-evidence` supply freshness and relevance patterns, not a Buck runtime guarantee.