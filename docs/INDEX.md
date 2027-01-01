# Documentation index

Open the one file that answers your question.

| Question | File |
|---|---|
| Where is the code for X, and what does it call? | [`code-map.md`](code-map.md) |
| What does each screen do? | [`screens.md`](screens.md) |
| How is the app built (diagrams, technologies), and why? | [`architecture.md`](architecture.md) |
| How do I run it locally, in Docker or in Kubernetes? | [`running-and-deploying.md`](running-and-deploying.md) |
| What do other learning apps do, and which ideas could we build next? | [`learning-app-ideas.md`](learning-app-ideas.md) |
| API contract, build plan | `study-track-api`, `docs/` |
| What rules must code follow? | `.github/instructions/*.instructions.md` and `.github/skills/*/SKILL.md` |

## Keeping them current

| Change | Update |
|---|---|
| Route or service added, moved or removed | `code-map.md` |
| Screen behaviour | `screens.md` |
| Design decision, technology, layer or main flow | `architecture.md`, and `src/app/features/admin/architecture.content.ts` for what the Admin page shows |
| Commands, URLs, ports | `../README.md` and `running-and-deploying.md` |

`bash scripts/check-docs.sh` checks the code map and the links.
