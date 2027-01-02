# What is Janissary?

<img class="agent-float" src="/agents/yusuf-south.png" alt="" />

Janissary is an **Agentic Working Environment**. This is a very broad mission. In practice, Janissary is meant to be a way to augment the workflows you already have with AI. It's useful for work like software development, but could be useful for many other creative activities like writing a book, creating a video, or just managing the documents on your computer.

## Projects and workspaces

<img class="agent-float left" src="/agents/hakim-south-east.png" alt="" />

Everything in Janissary is based around a project. A project is a folder on your computer that holds the files for one piece of work, whether that's an app, a book, or a set of videos. You start Janissary in that folder, and your tabs, agents, and settings all belong to it.

Workspaces let work happen in parallel within a project. A workspace is a separate, disposable copy of the project, and each agent you launch gets its own by default. One agent can redraft a chapter while another checks the references, and neither trips over the other's changes or yours.

Git and GitHub make this work. Each workspace is a fresh git clone of the project's repository on GitHub, so it starts from what you've pushed. An agent sends finished work back as a branch, which you can review as a pull request before it joins the project.

You can also work without a workspace, directly in the project directory, but at greater risk. An agent there changes your real files instead of a copy.

## Where the design comes from

The core of the design draws on four kinds of software you may already know:

- **Terminals**, where you type a command and read what comes back.
- **Terminal multiplexers** such as tmux, which keep many sessions running at once and let you move between them.
- **Integrated development environments**, which put the editor, the file tree, and your changes in one place.
- **Web browsers**, where everything you open gets a tab.

Janissary is also an exploration. It asks how AI can make us more productive in whatever we need to use a computer to do.
