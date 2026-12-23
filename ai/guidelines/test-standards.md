# Test standards

These fourteen standards judge how good a test is. They come in five groups: fault detection, assertion strength, case selection, test doubles, and independence. [Testing practices](testing-practices.md) owns what to cover and how to write, place, and run tests.

Meet the standards in every test you write or change. When a test misses one, cite the standard by its name. Each one needs judgment, so anything a lint rule can decide is left to the linter.

## Fault detection

- **Rejects a wrong implementation.** At least one plausible wrong version of the code would fail the test. It breaks when every plausible wrong version would pass too, such as a save test that checks only the text it passed in. A test that catches only some mistakes is fine, such as a single fixed example that code returning its literal answer would pass, because its neighbors can catch the others.
- **Expected value from the requirement.** The expected result comes from the spec, plan, or requirement, not from repeating the code's own logic. It breaks when the test works out the expected value with the same formula or helper as the code, or copies whatever the code printed. A literal worked out by hand from the requirement is fine, even though it equals what the code returns today.
- **Tests what its title claims.** The action and assertions exercise the behavior the title names. It breaks when the test triggers or checks something else, such as a title about a rejected save over a test that only saves successfully. A title that leaves out setup detail is fine when the behavior it names is the one checked.

## Assertion strength

- **Asserts the specific result.** The test checks the promised value or effect, not only that something is defined or truthy. It breaks when a wrong value of the right type would pass, such as checking that a parsed date exists but not which date it is. A presence check is fine when presence is the whole promise, such as a dialog appearing after a click.
- **Asserts observable behavior.** The test checks outputs and effects, not internal structure that a safe refactor would change. It breaks when a refactor that keeps every output and effect would fail the test, because the test reads private state or the order of internal calls. Checking a call that leaves the code under test is fine when that call is the effect, such as a request sent or a file written.
- **Checks which error.** An error test identifies the expected error, not only that something threw. It breaks when an unrelated failure would satisfy it, such as a typo in the test's own setup. Matching only the error's type, code, or a distinctive part of its message is fine when that tells it apart from other failures.

## Case selection

- **Covers boundaries.** The tests for a behavior include both sides of each limit it defines. It breaks when a limit of 200 is tested at 10 and 5,000 but not at 200 and 201. Leaving out a limit is fine when it belongs to something the code only calls, and the behavior under test doesn't define it.
- **Covers error and empty cases.** The tests for a behavior include the failures, cancellations, and empty inputs it promises to handle. It breaks when only the successful path is tested and the requirement also says what happens on failure. Leaving out a failure is fine when the behavior makes no promise about it.
- **Each case adds something.** A case can fail for a reason its neighbors can't. It breaks when several inputs take the same path to the same kind of result, so any one mistake fails all of them or none. Cases that look alike are fine when each one sits on a different branch or a different side of a limit.

## Test doubles

Using a mock, stub, or fake is never a finding in itself. Only a mock that hides the behavior the test claims to check is one.

- **Does not mock the tested behavior.** The code the test claims to check really runs. It breaks when the function, hook, or module the test is about is replaced, so the assertions only see the replacement. Replacing a dependency around that code is fine, such as the network or a child process.
- **Does not just echo a mock.** The test's only assertion is not a value the mock was told to return. It breaks when the test sets a mock's return value and then checks only that the same value came back unchanged. Asserting a value that started in a mock is fine when the code under test had to select, transform, or route it.
- **Matchers as tight as the requirement.** No matcher or call count is loose where the argument or count matters. It breaks when the requirement names an argument or a count, and the test accepts any argument, part of an object, or more calls than promised. A loose matcher is fine for a value the requirement leaves open, such as a generated ID.

## Independence

- **Independent of other tests.** The test passes alone and in any order. It breaks when it reads state an earlier test left behind, such as a record the case above it created. Sharing a setup block is fine when the block builds fresh state for each test.
- **Restores what it changes.** Mocks, globals, environment variables, and files are put back. It breaks when a changed environment variable, a replaced global, or a temporary file outlives the test, including when the test fails partway through. Leaving the cleanup to a shared teardown or to the test runner's configuration is fine.
