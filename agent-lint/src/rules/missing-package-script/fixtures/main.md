# Main fixture

`npm run check:diffs` reports a missing run target.
`npm run missing-twice` and `npm run missing-twice` again.
`npm run-script missing-long` reports a missing run-script target.
```
npm run missing-fenced
```
`npm start` reports a missing shorthand.
`npm test` passes.
`npm run Build` differs only in case.
Run npm run build in prose and it passes.
`npm run test` in a span passes.
```
npm run build
```
`npm run env` yields nothing.
`npm ci` yields nothing.
`npm --prefix agent-lint run typecheck` passes.
`npm --prefix=agent-lint run typecheck` passes.
`npm --prefix agent-lint run build` reports against the nested manifest.
`npm --prefix=agent-lint run build` reports against the nested manifest.
`npm run typecheck` reports against the root manifest.
