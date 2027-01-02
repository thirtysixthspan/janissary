# SSH tab

An SSH tab is a terminal on another computer. It fills the whole tab, so you can work on a server or a second machine right beside your local tabs.

```
ssh devbox                    connect to a computer named devbox
ssh -p 2222 admin@devbox      with a user name and port
```

Type the command in a shell tab's command bar. Janissary runs the `ssh` program you already have, so your keys, your SSH settings, and any option you'd normally use all work here too.

## Work on the other computer

<img class="agent-float" src="/agents/mahir-south.png" alt="" />

There's no command bar in an SSH tab. Everything you type goes to the other computer, including the password or security question you might get when you connect. To run one of Janissary's own commands, switch to a shell tab first.

The tab is named after the computer it's connected to. If you open a second connection to the same one, its tab gets a number, such as `devbox-2`. Other tabs can send it input, and you can schedule commands for it, just as you can with an agent's tab.

See [SSH sessions](/user-documentation/advanced-agents/harness#ssh-sessions) for how names and options are handled, and [Send input to a tab](/user-documentation/command-bar/send) for typing into it from elsewhere.

## Save the computers you use often

You can save a connection once and open it by name from then on:

```
hosts add lab ops@lab.local:2222 ~/work
ssh lab
```

This one signs in as `ops` on port 2222 and starts in the `~/work` folder. To see everything you've saved, type `hosts`. It opens a list where you can add, change, or open a connection with the mouse.

See [Hosts](/user-documentation/tab-types/hosts) for managing the list, and [Saved hosts](/user-documentation/advanced-agents/harness#saved-hosts) for what's remembered about each one.

## When the connection ends

<img class="agent-float left" src="/agents/orhan-south-east.png" alt="" />

The tab closes as soon as the connection does, whether you log out, the network drops, or the connection never worked. SSH tabs don't come back when you restart Janissary either.

If a tab closes before you can read why, play its recording. Janissary records each SSH session on your own computer, including any error at the end. For a tab named `devbox`, type `play devbox` in a shell tab. The recording holds everything that was on screen, so treat it with care if that included anything private.

See [Recording an SSH session](/user-documentation/advanced-agents/harness#recording-an-ssh-session) for where recordings are kept and how to turn them off.

## Choose between SSH and a remote shell

`ssh` simply connects you to another computer. It's the right choice for looking after a server, or for a machine that doesn't have Janissary.

To work on your project there, use `shell on devbox` instead. That needs Janissary and a copy of your project on the other computer. In return, it gives you a separate workspace for the project, a command bar, and a session that Janissary can reconnect to if the network drops.

See [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents) for setting that up and for running agents on another computer.

## Learn more

- [SSH sessions](/user-documentation/advanced-agents/harness#ssh-sessions): every rule for SSH tabs, saved hosts, and recordings.
