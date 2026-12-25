# Changelog

All notable changes to PigMonitor are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- A Templates tab: the harness, model and thinking level of every role in every piggery template. Pick them from the models each harness really has, or set all roles at once with Economy, Balanced and Strongest (the models behind the three are yours to choose). A preview shows the exact lines of `config.yaml` before they are saved; comments and everything else in the file stay, and a file that changed meanwhile is not overwritten. The tab also edits a template's prompts and limits, copies a template under a new name, and compares yours with piggery's own version.
- What each agent runs on, everywhere: harness, model, and how hard it thinks as a row of bars.
- A panel beside the Overview and the Graph (over them on a phone) with an agent's task, model and thinking with pickers, context used, live tail, and Stop, Retry, Reload, Resume, Session and Kill.
- A bar on top of the Overview and the Graph for whoever needs you, with the command it wants to run when the agent is open in Paseo.
- Notifications from Paseo when an agent needs you, something broke or a team stands still with a task not handed back (its gate is mailed first) or is done, and, when switched on, when a gate answered (Settings → Notifications).
- Shortcuts, `Mod+Shift+M` for PigMonitor and `Mod+Shift+J` for the next agent that needs you, and Command Center entries for them and for each tab.
- Built-in pictures for everyone who has none of their own, by role. Settings → Avatars goes back to initials.
- Activity on the Overview also lists piggery's notices, such as a failed turn or a team that lost its gate.

### Changed

- PigMonitor now requires Paseo 0.22.4 or newer.
- A new look for every tab. Only a state has a colour now: teams and roles no longer do, and the colours saved for teams are ignored. The Overview has lanes with what is happening now written on them, the Graph a dotted canvas with neutral lines, and the Sessions list the same rows as the rest.
- The Graph draws teams as a tree, and cards slide in, status dots pulse and working cards shimmer, as in [TavrixUI](https://tavrixui.vercel.app/components)'s Agent Crew.
- The live tail reads as a trail of steps: each tool call shows its command and the results under it, newest first, so on a phone what the agent is doing now is in view without scrolling.

### Fixed

- The Overview no longer crashes with piggery 0.14.0 when nothing has happened yet.
- The Sessions list draws no line beside a team member when nobody further down hangs on it.

## [0.2.1] - 2026-10-12

### Added

- Avatars for solo sessions: Settings → Avatars has a Solo library after the five roles, and solo sessions get its pictures the way a role does, in Auto and in Manual. Your own Paseo session keeps what it shows today.

### Changed

- Avatars in Auto: everyone with a role now gets a picture whenever their role's library has one. In a team each picture is used once per role while any is free; after that the least-used ones are shared, so a second Lead with one Lead picture shows it instead of initials. A newly added picture goes to someone who shares one, earliest first, and nobody with a picture of their own moves. Only a role with no pictures shows initials.

## [0.2.0] - 2026-10-11

### Added

- Avatars for people with a role, set in Settings → Avatars: each role has its own library of pictures you upload, several at once by choosing, dropping or pasting them (PNG, JPEG or WebP, square-cropped and stored at 256 x 256), from Paseo desktop or web, and in Auto, the default, everyone gets a picture from their role's library by itself, each used once per role in a team, live teams first, newcomers included; when a team has more people in a role than pictures, its latest arrivals keep their initials. In Manual a role with one picture gives it to everyone, and a role with several lists its people so you pick each one's picture (pictures may be shared). Everyone shows initials until their role has pictures.
- The manifest names the plugin and lists screenshots of the Overview, Graph and Sessions tabs for its page on paseo.sh/plugins. The screenshots ship in `docs/media`.

### Changed

- Events on the Overview timeline sit at the time piggery logged them, and events that fall close together share one dot that shows how many there are, coloured by the most serious of them.
- The current state's bar on the Overview timeline stays visible however short it is, and an exit's label moves to the left when it would run past the edge.
- The README shows how to install a release with `--ref` and says that `paseo plugin update` follows the main branch unless given a release tag.

### Fixed

- PigMonitor now requires Paseo 0.11.0 or newer. 0.1.0 declared 0.9.1, but its sidebar entry and screen use plugin APIs that first shipped in Paseo 0.11.0.

## [0.1.0] - 2026-10-11

First release.

### Added

- Overview: a timeline of every team and agent, coloured by state, with who needs you and unread mail. State changes are kept for 7 days.
- Graph: each team as an org chart. Any agent or team opens a detail dialog.
- Sessions: read an agent's transcript and mail, write to it with pasted images attached, stop its turn, or resume an ended Claude session in Paseo.
- A workspace panel with the same views, scoped to that workspace's directory.
- Settings for the piggery binary, the piggery database and the colour palette.
- Looking only reads: `piggery ps --view` and `piggery tail --view` with `--no-start`, and piggery's database opened read-only. Stop, Kill, Switch model, Resume and Release held mail go through piggery, and the destructive ones ask first.

[Unreleased]: https://github.com/Patruxs/PigMonitor/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/Patruxs/PigMonitor/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Patruxs/PigMonitor/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Patruxs/PigMonitor/releases/tag/v0.1.0
