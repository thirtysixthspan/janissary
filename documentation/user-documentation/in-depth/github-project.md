# Setting up a GitHub project

Create a repository on GitHub, set it up on your computer, and give agents a token so they can push their work. For the short version and how this differs from working in a plain folder, see [Starting the app](/user-documentation/getting-started/startup#set-up-a-project-with-github).

You need a [GitHub](https://github.com) account and `git`. The `gh` command is GitHub's own command-line tool. It's optional for the setup, but agents use it to open pull requests and to sign in when they push, so [install it](https://cli.github.com) too.

## What each setup gives you

| | Plain folder | Git on your computer only | Git and GitHub |
|---|---|---|---|
| Terminals, editor, and file viewers | Yes | Yes | Yes |
| History of changes, and the diff tab | No | Yes | Yes |
| Workspaces, so agents work in their own copies | No | No | Yes |
| Agents push branches and open pull requests | No | No | Yes, with a token |

Workspaces are cloned from the repository's `origin` remote, so a repository that exists only on your computer can't have them. Without a usable `origin`, `shell` opens in the project folder instead, and a harness is refused unless you add `--no-workspace`:

```
harness claude --no-workspace
```

An agent started that way changes your project's files directly.

A plain folder is fine for a quick look or for files you don't mind changing. For anything you care about, or to have several agents working at once, set the project up with GitHub. You do this once per project:

1. [Create a repository](#create-the-repository) on GitHub and clone it, or [use a folder you already have](#use-a-folder-you-already-have).
2. [Keep the token out of git](#keep-the-token-out-of-git) by ignoring `.janissary/`.
3. [Create an access token](#create-the-access-token) that can reach only this repository.
4. [Save the token](#save-the-token) in `.janissary/github-token`.
5. [Start Janissary and check](#check-that-it-works) that a workspace can push.

## Create the repository

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

For a new project, create the repository on GitHub first and then clone it. That sets up `origin` for you.

1. Go to [github.com/new](https://github.com/new) and enter a name, such as `taco-site`.
2. Choose **Private** unless you want anyone to be able to read it.
3. Add a README file. A workspace needs at least one commit to start from, and this creates it.
4. Create the repository, then copy its address from the **Code** button.
5. Clone it and go to the new folder:

```
git clone https://github.com/<you>/taco-site.git
cd taco-site
```

A private repository asks you to sign in when you clone it. GitHub doesn't accept your account password there. The easiest way is to run `gh auth login` first and let it set up git for you.

If you have `gh` and you're signed in, one command does all of it:

```
gh repo create taco-site --private --add-readme --clone
cd taco-site
```

## Use a folder you already have

If your files are already in a folder, create the repository on GitHub without a README, so the two histories don't conflict. Before you commit, check the folder for passwords, keys, and anything else you don't want on GitHub, and list those files in `.gitignore`. Then run this in the folder:

```
echo '.janissary/' >> .gitignore
git init -b main
git add .
git status
git commit -m "Start the project"
git remote add origin https://github.com/<you>/taco-site.git
git push -u origin main
```

`git status` shows what's about to be committed. Read through it before you go on. If the folder is already a git repository, skip `git init`.

## Keep the token out of git

<img class="agent-float left" src="/agents/yusuf-south-east.png" alt="" />

The token goes in the project's `.janissary/` folder, so make sure git ignores that folder before you save it. Either command does this:

- `janus init` adds the rules to `.gitignore`, and also sets up the folders used by the [product development workflow](/user-documentation/getting-started/product-workflows). See [Creating a new project](/user-documentation/in-depth/creating-a-new-project#scaffold-the-project) for everything it adds.
- `echo '.janissary/' >> .gitignore` adds just the one rule.

Commit and push the updated `.gitignore`, so your workspaces get it as well.

## Create the access token

A personal access token, or PAT, is a password for a program. This one lets agents push to one repository without giving them your GitHub login, which workspaces are kept away from. Without a token, agents can still work in their own copies, but pushing will usually fail.

1. Open [GitHub's new token page](https://github.com/settings/personal-access-tokens/new). This makes a fine-grained token, the kind you can limit to one repository.
2. Give it a name you'll recognize, such as `janissary taco-site`, and an expiration date.
3. Under **Repository access**, choose **Only select repositories** and pick your project.
4. Under the repository permissions, set **Contents** to **Read and write** and **Pull requests** to **Read and write**. **Metadata** is set to **Read-only** for you.
5. Generate the token and copy it. GitHub shows it only once.

Anyone with the token can change the repository, so treat it like a password. If it's ever exposed, delete it on GitHub and make a new one. For a repository that belongs to an organization, choose the organization as the **Resource owner**. An administrator may have to approve the token before it works.

## Save the token

Create the file, and make it readable only by you:

```
mkdir -p .janissary
touch .janissary/github-token
chmod 600 .janissary/github-token
open -e .janissary/github-token
```

The last command opens the file in TextEdit. Paste in the token with nothing else, save, and close it. Pasting it into a file rather than a command keeps it out of your terminal's history.

Then check that git ignores it:

```
git check-ignore .janissary/github-token
```

If this prints the file's path, the token is safe from being committed. If it prints nothing, go back to [Keep the token out of git](#keep-the-token-out-of-git).

Janissary reads tokens when it starts. If it's already running for this project, stop it with `janus stop` and start it again. You can also keep a token in `~/.janissary/github-token` to use it for every project. See [Where to put a token file](/user-documentation/advanced-agents/tokens#where-to-put-a-token-file) for which one wins.

## Check that it works

Start Janissary with `janus`, then type `shell` in the command bar to open a terminal in a workspace. In that terminal, run:

```
git push --dry-run origin HEAD
```

This signs in to GitHub without changing anything. If it reports that everything is up to date, agents can push from their workspaces.

If something goes wrong:

- **The shell opens without a workspace.** The project has no `origin`, or it can't be read. Run `git remote -v` in the project's folder to check the address.
- **The push is refused or asks for a login.** Check that the token covers this repository, has **Contents** set to **Read and write**, and hasn't expired. Then restart Janissary.
- **Pushing works, but opening a pull request doesn't.** Check that `gh` is installed and that **Pull requests** is set to **Read and write**.
- **Only Codex can't push.** Codex hides tokens from its commands by default. Run `janus init` to install settings that fix this, and see [Pushing to GitHub needs a token](/user-documentation/advanced-agents/workspaced-agent#pushing-to-github-needs-a-token).

When the token expires, make a new one, replace the contents of the file, and restart Janissary.
