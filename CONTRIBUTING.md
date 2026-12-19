# Contributing to Academy Arcade

For a bug, include a small reproducible example with the game, operating system and Herdr version. Use a sample position and remove personal data. Discuss new games or changes to the desktop experience before implementation.

## Local checks

From the directory containing this file, use Node.js 24 to run `node --test`. The tests use built-in Node modules and in-memory Herdr views. No package install is required.

With Herdr desktop installed, run `herdr-app check mods/academy-arcade`. Install only the two runtime items described in the [README](README.md) in a separate Herdr profile. Run the manual checks in [RECIPE.md](RECIPE.md). Test close, minimize, resume, keyboard focus, layout switching and a real restart. A Node test cannot check the native window renderer.

## Changes

Keep game rules in the matching rules module. Keep rendering, input and timers in the view. Validate saves and preserve unknown formats. Keep native desktop commands separate from game actions. Avoid new global shortcuts, services or dependencies.

Include a regression test and a screenshot for visible changes. Use original artwork or provide the source, license and attribution for each new asset. Keep personal profiles and generated editor files out of contributions. Contributions are intended for distribution under this project's [license](LICENSE).
