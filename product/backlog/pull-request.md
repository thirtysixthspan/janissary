<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* The header of a batched question looks like:
Question from claude-2
ChecksQuestion 2 of 3
Which checks should I run after any change?
Lint changed files
Typecheck affected projects
Server tests for changes
Web tests for changes
Remove the 'Question from <agent>' header on all question types but replace it with Question <number> of <total> on batched questions. Remove the question ID line.
