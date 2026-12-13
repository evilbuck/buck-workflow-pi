# Scouting notes

Question: how can an agent show that the requested outcome actually happened before it calls a task done? Research only; no upstream installation.

Upstream source inspection: the Claude Stop hook reads report status rather than deciding from final prose. Ordinary findings on DONE send the agent back with a reason; three identical blocks lead to an attempted UNRESOLVED handoff. A missing verifier, bad output or infrastructure error permits a local stop. Independent PR checks are a separate boundary. Local silence is not success.

Buck source inspection: b-build and its supervisor already judge criteria against reported evidence. The supervisor reads the report, not the original observations. A real research worker once reported four artifacts but only its index existed in the expected checkout. The supervisor rejected the handoff and the worker recovered its files. Check the intended target, not the worker narrative.

Open design distinction: a skill can prescribe the behavior on every task it governs; only a host or supervisor can require that it runs before completion. No runtime was exercised in this scout.