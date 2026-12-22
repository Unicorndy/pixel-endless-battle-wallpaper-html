# Notes for a new session

This repository holds pixelfx (a JavaScript pixel-effects library) and two things built with it.

| Project | Where | Start with |
|---|---|---|
| **Endless Township**: playable isometric town-builder RPG | `township/`, built to `Endless Township.html` | `township/HANDOFF.md` |
| Endless Battle: the animated wallpaper that came first | `wallpaper/`, built to `Endless Battle.html` | `wallpaper/README.md` |

- Township imports pixelfx from `src/` and the audio engine from `wallpaper/js/audio/`. Changes there affect both projects.
- To add monsters, shops, towns and so on, read `township/docs/CONTENT.md`.
- After a change to Township: `node --test township/tests/`, `node township/tools/build.mjs`, `node township/tools/check.mjs`.
- Keep `src/LICENSE` (pixelfx's own, MIT) and `NOTICE.md` in built files. `index.html` is the live site: a copy of `Endless Battle.html`. Record decisions in the project's Markdown files; sessions are not kept.
