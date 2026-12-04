# Writing developer documentation

Write specs, plans, guidelines, and developer-facing README sections for contributors who know how to run the app and need to understand its behavior and design. Use the [writing guidelines](human-writing-guidelines.md) for tone and the [user documentation guide](user-documentation.md) for end-user content.

## Specs describe behavior precisely, not just architecture

Write each `product/specs/` file so a contributor can predict exactly what the app does for an input, including errors and edge cases, without reading code. Match the existing spec style:

- Cross-reference other specs with `[[filename]]`, omitting `.md`, to avoid duplicating their explanations. A link to an unwritten spec may mark a gap.
- Name the implementation owner, file, or function where it disambiguates behavior.
- Quote error and usage messages verbatim.
- Give relevant edge cases their own section, including duplicates, empty results, missing targets, and malformed input.
- Give surprising decisions a short rationale inline.

## README: minimize time-to-first-success

Open with what the project does and why someone would use it. Show verbatim install and run commands in the smallest working example before design discussion. Link to `product/specs/` for architectural detail and command reference. Update setup instructions in the same PR as a setup change.

## Onboarding: answer "where do I look first?"

Make the starting points clear in `README.md`, `AGENTS.md`, and the guidelines. Use `product/specs/` for current behavior, `product/plans/` for intended changes, and `ai/guidelines/` for conventions. Fix duplicated or contradictory guidance. Use questions from new contributors or a fresh session to find gaps.

## Technical specs and plans

Follow the [plan template](plan-template.md), including its storage and formatting rules. Provide only the detail needed to make implementation decisions, including API or interface shape and rationale. Briefly cover rejected alternatives where the choice needs explanation. Move the plan when its status changes.

## Record decisions, not just outcomes

Record the context, options considered, and consequences of non-obvious decisions inline in the relevant spec or plan. Use a separate decision record only when a decision spans enough specs to need its own page.

## Comments explain why; specs explain what and when

Comment only where the reason is hard to recover from code, such as a workaround, a constraint, or the failure of an apparently simpler approach. Keep command syntax, observable behavior, edge cases, and errors in the spec, where readers can find them without opening code. Write each with the change and correct it when it drifts.

## Keep developer docs versioned and reviewed like code

Prefer several small, focused developer docs versioned in the repository. Follow [Architecture principles](architecture-principles.md) §10 for same-change updates. Require the spec to match the code before a behavior-changing PR is done. Link genuinely external documentation from the PR description so reviewers can check it for drift.
