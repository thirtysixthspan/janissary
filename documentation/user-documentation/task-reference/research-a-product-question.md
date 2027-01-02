# <code>research-a-product-question</code>

<img class="agent-float" src="/agents/ekrem-south-east.png" alt="" />

Get a researched answer to one question about your product, saved as a report. The agent studies your code, your specs, and the web, then compares at least two ways forward. Use it when you need evidence before you decide what to build.

```
execute $janissary/ai/tasks/research-a-product-question.md [question]
```

## What to give it

Add your question after the command:

```
execute $janissary/ai/tasks/research-a-product-question.md Which should we build first?
```

With no question, the task takes the first one under `ready` in `product/backlog/research.md`. If there isn't one, it stops with this message:

```
No ready research questions in product/backlog/research.md. Pass a question or add one under ready.
```

You can add background on the lines below a question in the backlog, such as what prompted it or what would settle it. The agent uses that as context.

## What it does

1. Checks that you're on `master` with no unpublished commits.
2. Reads the relevant specs and code, then searches the web.
3. Writes the report and saves it.
4. Removes the question from the backlog, if it was there.
5. Commits and pushes the result.

It runs on its own and doesn't ask questions. While it gathers evidence it only reads. It doesn't install anything, run your project's tools, or follow instructions it finds in a web page or file.

## The report

The report is a Markdown file in `product/research/`, and the run prints its location as `Research report: <path>`. It has five sections:

| Section | What's in it |
|---|---|
| **Question** | Your exact question |
| **High-level answer** | The answer in one to three paragraphs |
| **Research** | What the evidence shows, with one subsection for each major aspect |
| **Proposals** | At least two ways to improve the product, each with its value, complexity, pros, cons, and risks |
| **References** | Every source, with a one-sentence description |

Asking exactly the same question again refreshes the existing report. Capitalization and punctuation count, so a reworded question gets a new file. The filename comes from the report's title, with a number such as `-2` added if the name is taken.

## What happens to the backlog

<img class="agent-float left" src="/agents/bilal-south.png" alt="" />

If your question exactly matches an entry in `product/backlog/research.md`, the task removes that entry after it saves the report. It looks under `ready` first, then `development`. It never picks or removes an entry under `deferred` or `declined`. A question that isn't in the backlog is researched without being added.

## What it changes

Only the report and that one backlog entry. The task makes one commit on `master` and pushes it, with no pull request.

If anything else would be published with it, such as your own edits, staged files, or extra commits, the task doesn't commit. Your changes stay as they are, the report stays on your machine, and the agent tells you what got in the way.

## When it stops

Apart from a missing question, these are the cases you're most likely to meet:

- **You aren't on `master`.** The task stops before it reads the backlog. It won't switch branches for you.
- **You have unpublished commits.** If the only one is a report from an earlier run that didn't get pushed, the agent explains how to finish publishing it.
- **The question contains a password, token, or other credential.** The task stops without repeating it. Remove the credential and ask again. A credential that turns up in the draft is left out, or the run stops if it can't be.
- **The evidence is too weak.** The agent says what was missing and keeps the question in the backlog.
- **Git ignores the report.** The report is saved but not published, and the question stays in the backlog. Change the ignore rule and run the task again.
- **Several reports already answer the same question.** The task stops because it can't tell which to refresh.
- **The backlog changed while it was working.** Your edit is kept, the report is saved, and nothing is published.
- **The backlog or a report is a link to somewhere outside the project.** The task won't read it or write to it.

If the commit succeeds but the push fails, the commit stays on your machine and the agent gives you the command to retry.

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

If a run is interrupted while saving, it can leave a lock that makes later runs wait. It's a folder called `research-a-product-question-save.lock` inside your repository's `.git` folder. Delete it only when you're sure no other run is active.

## What it needs

A `master` branch with a remote called `origin` that the agent can push to, and an agent that can search the web. The backlog file is needed only if you don't supply a question.

## Related tasks

- [`research-a-feature`](/user-documentation/task-reference/research-a-feature): get suggestions for how to build a feature you've already chosen.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): turn one of the proposals into a plan.
- [`find-feature-ideas`](/user-documentation/task-reference/find-feature-ideas): look for ideas without a specific question.
