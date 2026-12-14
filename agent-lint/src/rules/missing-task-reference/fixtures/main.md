# Main fixture

`missing/span.md` in a span.
See missing/bare.md in prose.
`execute missing/execute.md` argument.
`execute guides/start.md "<bug text>"` with trailing arguments.
`guides/start.md:12` and `guides/start.md#section` pass.
`missing/suffixed.md:12` is missing.
`missing/frag.md#section` is missing.
`missing/twice.md` and `missing/twice.md` again.
[`missing/link-text.md`](missing/dest.md) is checked.
`$janissary/existing.md` passes under the config directory.
`$janissary/missing/janissary.md` is missing.
`docs/readme.md` differs only in case.
`../outside-config.md` escapes the config directory.
```
`missing/fenced.md` inside a fence.
```
`./docs/readme.md` differs only in case, dot prefix kept.
`/docs/readme.md` differs only in case, leading slash kept.
`$janissary/docs/readme.md` differs only in case under the config directory.
`$janissary/shared.md` exists only under the install root.
`$janissary/SHARED.md` differs only in case under the install root.
`$janissary/../outside.md` climbs out of the install root.
`ignored/pr-body.md` is absent and ignored.
`scratch/pr-body.md` is ignored in its token case.
`missing/a.md` is missing before an ignored path.
`ignored/b.md` is ignored between two missing paths.
`missing/c.md` is missing after an ignored path.
`ignored/café.md` is absent and ignored, with a non-ASCII name.
