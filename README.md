# Agent Monitor for Rex

[Japanese](README.ja.md)

Find local Codex, Claude Code, and Pi agents in [Rex](https://www.superlogical.com/rex) and jump to the pane that needs your approval or reply. This is an unofficial Raycast extension for macOS.

## Run from source

1. Install Raycast and [Rex](https://www.superlogical.com/rex). Place Rex at `/Applications/Rex.app`.
2. Open Rex and start a local agent. This extension was tested with Rex 1.0.1.
3. With Node.js 24 installed, run the following commands and open **List Agents** in Raycast.

```sh
git clone https://github.com/U5K492/agent-monitor-for-rex.git
cd agent-monitor-for-rex
npm ci
npm run dev
```

## Find an agent

- **List Agents** lets you search by agent name, session, pane, or ID. Press Return to focus the selected pane or ⌘R to refresh the list.
- **Jump to Waiting Agent** takes you straight to the only waiting agent. If several agents are waiting, choose one from the list. Assign a hotkey to this command for quick access.
- **Agent Monitor** shows agents waiting for approval or a reply first. Open **Add Widgets** in Raycast to add it. Hover over an icon to see the pane name and ID.

The widget refreshes about every 10 seconds while visible. Its background refresh interval is set to one minute.

## How it works

The extension uses the Rex CLI to read local session and pane names, process information, and status reports. If it can't match a report to the foreground process, it shows **Unknown**. It doesn't read terminal output, send data off your Mac, type into panes, or approve requests.

Before switching panes, the extension checks the target and its status again. If the pane closed or the status changed, refresh the list. If multiple Rex windows are connected, you can choose which one to focus.

## If the list is empty

Make sure Rex is running from `/Applications/Rex.app`, then press ⌘R in **List Agents**. Only panes on your Mac appear in the list.

## Development and license

Run `npm test`, `npm run lint`, and `npm run build` to verify the extension. Run `node scripts/check-docs.mjs` to check the public documentation for Japanese text. CI runs this check before installing dependencies.

This project uses the [MIT license](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Pi icon's source and license.

## Releases and Store updates

With Node.js 24, update the version (for example, with `npm version patch --no-git-tag-version`) and include the changelog in the same pull request. After merging, tag the merge commit with the matching version (for example, `v0.1.1`) and push the tag. CI verifies the build and publishes a GitHub release with the extension package (`.rayext`), Store source archive (`-store.zip`), and `SHA256SUMS`.

To update the Store, check out your submission branch in `raycast/extensions`. Make sure `extensions/agent-monitor-for-rex` has no uncommitted changes. From this repository, run the following command.

```sh
sh scripts/sync-store.sh /path/to/extensions
```

Review the staged changes with `git diff --cached` in the submission checkout. Preserve the Store's release history and any Store-specific fixes before committing and pushing to the pull request.
