# Blockspression

A block language and a canvas editor for it, for apps that teach with blocks.
A host gives it the block definitions, and it provides the program types, the editing operations, the `.cadfly` file format, the editor and the walkthrough player.
It is TypeScript source: import it as `blockspression/src/...` from a project that bundles TypeScript (Vite, esbuild, vitest).
It needs `pixi.js` (version 8) next to it.

`ARCHITECTURE.md` says how it is laid out.
`npm run check` type-checks it and `npm test` runs its tests.
It is not ready for npm, so it is installed from GitHub, pinned to a tag.

[CADFly](https://github.com/mfs409/cadfly) is its first host.
It is under the MIT license.
