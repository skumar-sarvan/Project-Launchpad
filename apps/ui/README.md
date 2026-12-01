# Launchpad UI

The Launchpad screens: an Angular app with its own plain-CSS design system (`src/styles.css`). No CSS framework.

- `npm run build` (here, or from the repository root) builds it into `dist/ui`, which the Launchpad server serves.
- `npm test` runs its tests. `npm start` runs it with live reload while you work on screens (the server must also be running).
- Logic shared with the server (the theme maths) is in `../shared/theme-core.ts`.

See the repository's README.md and docs/SETUP.md.
