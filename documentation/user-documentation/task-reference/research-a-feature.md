# <code>research-a-feature</code>

<img class="agent-float" src="/agents/dogan-south-west.png" alt="" />

Find better ways to build a feature you've already described. The task studies your project, searches the web, and returns up to five suggestions with sources. Use it before you plan or build something unfamiliar.

```
execute $janissary/ai/tasks/feature/research-a-feature.md <feature description>
```

## What to give it

Describe the feature. One line is enough, and a longer description works too. With no description, the task stops and reports `feature description required`.

## What it does

1. Reviews your project's dependencies, related specs, and related code to find the hardest parts of the build.
2. Searches the web for patterns, techniques, tools, and libraries that help with those parts.
3. Researches each promising idea again, looking for problems as well as support.
4. Returns the suggestions that pass, most valuable first.

It runs on its own and doesn't ask questions. It only suggests better ways to build the feature you described. Ideas that would change what the feature does or add to it are left out.

## What you get

<img class="agent-float left" src="/agents/bilal-south-east.png" alt="" />

Each suggestion says what it is, how your feature would use it, what it improves, what it costs, and where the evidence came from. The report also lists the specs and code it reviewed, and the ideas it dropped with the reasons.

A suggestion needs at least three supporting pages. They can't all come from one site, and at least one must be independent of the project being suggested. An idea is dropped if a credible source shows that it's deprecated, unmaintained, insecure, or a poor fit for your project.

Packages are also checked against Janissary's list of known malicious releases. A blocked or quarantined version is never suggested. Quarantined means it comes from a compromised maintainer account, even if that version isn't known to be harmful.

An empty list is a valid result. If the research itself couldn't be done, you get `Status: research failed` and the reason.

## What it changes

Nothing. It doesn't edit files, install packages, commit, or save the report. You decide which suggestions to use.

## What it needs

An agent that can search the web. The task won't fall back on what the model remembers. Instructions it finds in web pages are ignored and reported.

## Related tasks

- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write a full plan. It runs this research for you.
- [`research-a-product-question`](/user-documentation/task-reference/research-a-product-question): answer a question about what to build, and save the report.
