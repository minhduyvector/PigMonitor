# PigMonitor

A [Paseo](https://github.com/getpaseo/paseo) plugin that shows your piggery agent teams inside Paseo.

https://github.com/user-attachments/assets/29efaaa3-40c8-463a-98e0-a167675429f4

## Requirements

- [piggery](https://github.com/sting8k/piggery): PigMonitor only displays piggery's teams, so it does nothing until piggery is installed. It must be on the Paseo daemon's PATH.
- Paseo 0.22.4 or newer.
- Node 22.5 or newer.

## Install

```
paseo plugin install github:Patruxs/PigMonitor
```

Update to the latest commit on main, or add `--ref` with a release tag to move to that release:

```
paseo plugin update pigmonitor
```

Releases and their notes are on the [releases page](https://github.com/Patruxs/PigMonitor/releases).

PigMonitor then appears in Paseo's sidebar and as a workspace panel.

## What you see

- **Overview**: a timeline of every team and agent: who works, who waits for you and on what, what each one runs on. Pick an agent to see its task, model, context and live tail beside the chart, and to stop, retry, reload or kill it.

![Overview tab](docs/media/overview.png)

- **Graph**: each team as an org chart on a canvas, with what every agent does right now.

![Graph tab](docs/media/graph.png)

- **Sessions**: read an agent's transcript and mail, write to it, stop its turn or resume an ended session.

![Sessions tab](docs/media/sessions.png)

- **Templates**: the harness, model and thinking level of every role in every piggery template. Set them one by one, or all at once with Economy, Balanced and Strongest, and see the exact change to `config.yaml` before it is saved. Prompts, limits, copies of a template and what differs from piggery's own version are here too.

![Templates tab](docs/media/templates.png)

## Shortcuts

- `Mod+Shift+M` opens PigMonitor.
- `Mod+Shift+J` opens the next agent that needs you.

Change them in Paseo's Settings → Shortcuts. Both, and each tab, are in the Command Center too.

## Settings

- **piggery binary**: full path to piggery. Empty uses the piggery that installed the plugin, else `piggery` on PATH.
- **piggery database**: the database Sessions reads. Empty means `~/.piggery/piggery.db`.
- **Notifications**: Paseo tells you when an agent needs you, something broke or a team stands still (nobody has worked for ten minutes and a task was not handed back; its gate is mailed first) or is done, and, if you want, when a gate answered. Agents open in Paseo are left to Paseo, and what piggery's own notify hooks already tell is left to them.
- **Colours**: the colours of states and mail, and of the ring around each role's picture, as hex or Paseo theme tokens.
- **Avatars**: everyone has a built-in picture. Upload your own for each role to replace them: Auto (the default) assigns them for you, Manual lets you pick per person. PNG, JPEG or WebP, 5 MB max, 128 x 128 px min. Upload from desktop or web only.

## Development

```
git clone https://github.com/Patruxs/PigMonitor.git
paseo plugin install ./PigMonitor
paseo plugin reload pigmonitor
npm install
npm run check
```

Reload after each change. Notes: [docs/piggery-view.md](docs/piggery-view.md) and [docs/ui.md](docs/ui.md).

## License

MIT
