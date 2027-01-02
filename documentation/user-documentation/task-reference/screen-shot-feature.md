# <code>screen-shot-feature</code>

<img class="agent-float" src="/agents/ahmed-south-east.png" alt="" />

Take new screenshots of the feature in an open pull request. The task runs the pull request's code in a temporary copy of the app, uses the feature, and saves the images on its branch. Use it when the interface has changed and the old images no longer match.

```
execute $janissary/ai/tasks/feature/screen-shot-feature.md <pull request number>
```

## What to give it

Give the number of an open pull request. The task stops if you leave it out. If the pull request's branch isn't checked out, the task checks it out for you, as long as you have no uncommitted changes.

## What it does

1. Reads what the pull request changes and which images it already has.
2. Starts a temporary copy of the app. It never uses your live session.
3. Uses the feature in a browser and takes a few shots, usually two to five.
4. Looks at each image to confirm that it shows the feature, and retries if it doesn't.
5. Stops the temporary app and reports a caption for each image.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/orhan-south.png" alt="" />

Only images in `product/screenshots/`, in a folder named after the pull request number. Existing images are retaken under the same names. Images of things that are no longer in the app are removed, and new behavior gets new images. If a retake fails, the old image stays.

The task commits the images and pushes them to the pull request's branch. It doesn't edit the description, so the new images won't appear there until you add them or run [`update-pull-request`](/user-documentation/task-reference/update-pull-request). It never merges or closes the pull request.

When another task runs this one, it leaves the images uncommitted for that task to handle.

## When it can't take screenshots

If the pull request changes nothing you can see, no browser is attached, or the app won't start, the task leaves the existing images alone. Its report says `Capture: not possible` and gives the reason.

## What it needs

- A harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser).
- GitHub access that can push to the pull request's branch.

## Related tasks

- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): refresh the description and its screenshots together.
- [`test-pull-request`](/user-documentation/task-reference/test-pull-request): check that the feature works, not only how it looks.
- [`take-documentation-screenshots`](/user-documentation/task-reference/take-documentation-screenshots): retake the images used in the documentation.
