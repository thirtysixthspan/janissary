# Profiles

A profile opens a whole set of tabs with one command. If you start each morning by opening the same agent, the same files, and the same folder list, you can write that down once and have Janissary set it up for you.

A profile is a short text file that lists commands, one on each line. They're the same commands you'd type yourself, so there's nothing new to learn. You can keep a profile for each kind of work you do, such as writing, planning, or reviewing. Janissary also comes with a few to get you started.

## Open a set of tabs with one command

<img class="agent-float" src="/agents/demir-south.png" alt="" />

Type `profile launch` and the profile's name in the command bar:

```
profile launch planning
```

Janissary runs the profile's commands in order, and the tabs appear as it goes. This one is built in. It opens an OpenCode agent, a list of its files at the side, and your notifications. A smaller profile might open just the two files you're working on:

![Three tabs in a row: the janus shell tab, and two editor tabs that a profile opened beside it.](/screenshots/profile-group.png)

If one command in a profile fails, the rest still run, so a single problem doesn't cost you the whole setup. Launching adds to what's already open and doesn't close anything. If you launch the same profile twice, an agent whose name is already in use isn't opened again, so close the old tabs first when you want a fresh start.

See [Launching a profile again](/user-documentation/in-depth/profiles#launching-a-profile-again) for what happens to tabs that are already open.

## Pick a profile from a list

You don't have to remember the names. Type `profile launch` on its own, and a list opens. Move through it with `↑` and `↓`, and press `Enter` to choose one.

The profiles you wrote for this project come first, followed by the ones that come with Janissary: `debugging`, `default`, `features`, `planning`, and `product-review`. In a shell tab, choosing one doesn't start it right away. It puts the command in the command bar, so you can check it and press `Enter` again. To see the names without opening the list, type `profile list`.

See [Picking a profile to launch](/user-documentation/in-depth/profiles#picking-a-profile-to-launch) for how the list behaves in other tabs.

## Write your own

<img class="agent-float left" src="/agents/dogan-south-east.png" alt="" />

Make a folder called `profiles` in your project, and add a file to it named after the profile, ending in `.rs`. This one is `profiles/writing.rs`:

```
# An agent to help, today's chapter, and the project's files on the left.
harness claude as helper
edit $root/chapter-one.md
files on left $root
tab focus helper
```

Save the file, and `profile launch writing` is ready to use. Lines that start with `#` are notes to yourself, and `$root` stands for your project's folder. The last line puts you in the agent's tab when everything is open.

Anything you can type in a command bar can go in a profile, so you can also set the window's size, choose tab colors, or run an ordinary terminal command. To change a built-in profile, add a file with the same name to your own folder, and Janissary uses yours instead. Because profiles are ordinary files in your project, you can commit them with Git and share them with the people you work with.

See [Writing a profile](/user-documentation/in-depth/profiles#writing-a-profile) for the full rules and a longer example.

## Give an agent its first task

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

A profile can do more than open tabs. It can tell an agent what to work on, and ask again later:

```
harness claude as reviewer with review the newest open PR and summarize the risky changes
schedule refresh in reviewer every 2h check for newly opened PRs
```

The first line opens an agent and gives it a task. The second sends it a new instruction every two hours. Launch the profile in the morning, and the review is under way while you do something else.

The repeating instruction belongs to the agent's tab, so closing the tab stops it. The profile itself doesn't change, and one command sets it all up again tomorrow.

See [A worked example](/user-documentation/in-depth/profiles#a-worked-example) for this profile step by step, and [Scheduling](/user-documentation/command-bar/scheduling) for other ways to repeat a command.

## Learn more

- [Profiles in depth](/user-documentation/in-depth/profiles): every rule for writing, listing, and launching profiles, and what each error means.
