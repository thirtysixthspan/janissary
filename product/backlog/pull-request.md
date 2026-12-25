<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A work directory name that is not a single directory name has no defined handling, although every other invalid start condition in the playbook reports and stops.
Severity: 2/10, Risk: 1/10
The invocation paragraph added to `ai/tasks/workspace/start-application.md` defines the optional work directory name as a single directory name under the scratch root naming no subdirectory inside that working directory and no path outside the scratch root, and enumerates the name-only, seeds-only, both and neither combinations, but neither it nor Step 2's creation and seeding paragraphs say what to do when the name given is `a/b`, `..`, `.`, empty or absolute; Step 0 instead reports and stops for each of its invalid start conditions (no stop recipe, state that cannot be redirected into the scratch root, a scratch root that already exists) and Step 2 stops and reports an ignore exception it cannot repair, so the invalid-name forms are the one invocation variant left to improvisation.
An agent given a nested or escaping directory name must improvise — creating a subdirectory or a directory outside the scratch root, or seeding a different directory than the caller named — instead of the report-and-stop every other invalid start condition in the playbook gets.

