# Product management

## Plan and task formatting

When writing implementation plans or creating tasks, use natural line breaks only — do not artificially wrap lines at a fixed column width. Let long lines flow naturally so content remains readable in any viewport.

## Plan storage

Implementation plans live in `product/plans/`, organized into folders by status. Each plan is a single markdown file; move the file between folders as its status changes:

- `product/plans/draft/` — the plan itself is still being drafted and refined
- `product/plans/ready/` — the plan is finalized and ready to implement
- `product/plans/complete/` — the plan has been implemented
- `product/plans/deferred/` — intentionally put on hold; not planned for near-term work

Backlogs of smaller items live in `product/backlog/`: `bugs.md`, `chores.md`, `documentation.md`, `features.md`, `issues.md`, and `technical-debt.md`.
