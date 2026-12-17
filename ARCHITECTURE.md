# Architecture (draft)

This is the vocabulary and the contracts we have agreed on so far.
Nothing here is final, and the code does not follow it yet.

## The parts

- **IDE**: the shared core.
  The editor, its layout, the editing operations, undo, the palette, themes, and the assistant's mechanism.
  It places the runner's view on the page (docked, collapsed, full screen, or popped out).
  It does not know what a block means.
- **Block definitions**: what block types exist and how they compose.
  Each type has an id, a word, a category, its fields, and its slots.
  A field has a label, a kind (expression, text, choice, flag, asset, a name, or a pick of names) and a default.
  A slot is a place where other blocks go: the block types it accepts, how many it needs and allows, what it starts with, and a label.
  A slot may be deferred (its blocks run later, as a callback does) and may provide names to the blocks inside it, such as the actor that collected something.
  A slot may be optional (an else is not drawn until it is added), and may have a button in its header.
  A block that has several slots (an if has "then" and "else") needs nothing more.
  Program-level rules are here too: the entry script, an optional launch script, whether scripts may have names, and what scripts and global scripts may hold.
  The launch script holds what is fixed once for the whole run, such as a game's settings and what its session starts out holding.
  Every program of a host that has one has it, it cannot be removed or renamed, no block runs it, and it takes only the block types the rules give it.
  Categories are an ordered list with a label and a color token name.
  There is no per-block color.
  What only the editor's drawing needs (the eye, the power switch, view-only fields) is in an optional `editor` part of a block type, and what only the assistant needs (the hint) is in an optional `assistant` part.
- **Palette**: what the editor offers, as entries.
  An entry stands for one or more block types, its variants.
  When an entry is dropped, the first variant that the place accepts is the one made.
  So one "repeat" can be a different block type among shapes than among points, and every slot stays a plain list of what it accepts.
  An entry may carry a preset: fields and slot contents set over the defaults.
  Moving a block is the same: a block may become another variant of its entry if the new place accepts that one and the block's contents fit.
- **Names**: a field of kind `name` gives a name in a namespace (an actor, a variable), and a field of kind `ref` picks one.
  Names of one namespace belong to the whole program and may repeat, so a repeated name is a group.
  The editor builds the menu of a `ref` by looking through the program for `name` fields.
  Script names are the one namespace that the program itself gives.
  The runner keeps the real registry, and checks that a name exists.
- **Expressions**: a field of kind expression is text, typed and kept as it is.
  The editor does not read it.
  The runner parses it against its own grammar, checks it, and evaluates it, and reports what is wrong as a diagnostic.
- **Program**: scripts, blocks, arguments, and the file format.
  This is the data the IDE edits and sends to a runner.
  It is JSON with a version number, and it holds no assets.
  A block refers to an asset by name, in a field.
- **Assets**: the files a program uses, such as STL files or images and sounds.
  The IDE keeps a store of name to bytes and type, and offers add, rename and delete.
  The host says which kinds it accepts and how a field picks one.
- **History**: undo and redo belong to the IDE.
  They take back the program and the assets together, so a block never names an asset the project lacks.
- **Theme**: the colors, and optionally fill patterns, for the category tokens.
  A pattern theme serves people who cannot tell colors apart.
- **Runner**: the host's side.
  It checks a program, runs it, and shows the result.
  Inside it there is an interpreter (or a code generator), an engine, and a view.
  JetLag and CADFly each have one.
- **Host**: the small application that builds the block definitions, a runner and the IDE, and wires them together.
- **Assistant domain**: the words, examples and checker that the assistant mechanism takes from a host.

## The runner contract

- The IDE sends the whole program, with a version number, every time.
  It never sends edits.
- The runner answers for that version with OK, or with diagnostics.
  A diagnostic names a block id (and a field when relevant), a severity, and a message.
  The IDE highlights those blocks and ignores a reply for an old version.
- A running program may report diagnostics later in the same shape (a runtime error in a block).
- The answer may also carry the names the runner knows, by namespace, which the editor offers in place of its own scan of the program.
- A change to the launch script cannot be patched into a run: the runner says `Relaunched`, and starts over from scratch.
  A runner whose view cannot be launched twice in one page does it by reloading its frame, and the editor sends the program again when the frame says `Ready`.
- How the runner interprets the program is its own decision.
  It may interpret, generate JavaScript, restart, hot patch, or keep the last valid program running.
  The IDE does not know which.
- The runner can check a program without running it and without a view.
  The assistant's checker, the tests and the evaluation use this.
- Assets go in separate messages, sent once and sent again only when they change.
  A large asset goes as a transferable buffer.
  A missing or unreadable asset comes back as a diagnostic on the block and field that names it.
- The IDE talks to a runner through a message port.
  An iframe is the usual transport, so popping out means opening the same page in a new window.
  An in-page object may stand in until a host has a frame.
- A runner takes its size from the container the IDE gives it.

## Saving

- A project with no assets is saved as plain JSON: the program, with its version.
- A project with assets is saved as one zip holding `program.json` and an `assets/` folder.
- Opening accepts either form.
  Older files that carry base64 assets inside the JSON still open.
- The program's JSON is also the message the IDE sends a runner.
  Assets are the one exception to "the file is the message".
- The assistant's block text is a separate form, written for the model, and is neither a file nor a message.

## Dependencies

- Block definitions and the program are the base.
- The IDE depends on the base.
- A runner depends on the base.
- A host depends on all of them.
- The IDE never imports a runner, and a runner never imports the IDE.

## Status

- The block definitions, the palette entries with variants, the diagnostics and the runner protocol exist as types, with a checker and tests.
- The editor works on them.
  A block holds its blocks in slots, `BlockSet` is made from `BlockDefinitions`, the layout draws a labeled strip for each slot of a block that has several, and a palette entry (or a block taken out) becomes the block type that fits where it lands.
  Programs are saved as version 2, and a file of version 1 is made into slots by whoever knows what its blocks were (`parseProject` takes an upgrade).
- CADFly runs on it.
  Its interpreter, its assistant, its examples and its tests all read and write blocks in slots.
  The one place that still knows the older layout, one list in each block, is the reader of version 1 project files (`cad/oldFiles.ts`), which makes such a file into slots as it is opened.
- The runner protocol is used by the JetLag editor (`~/Desktop/tools/jetlag-blocks`): the page sends each program as a message with a version, and an in-page runner answers with diagnostics and starts the level again.
  CADFly's runner is still the page's own engine.
- The JetLag editor runs its game in a frame, which is the first real transport of the protocol: the editor's end is `FrameLink`, and the runner's is a page of its own.
  It has a launch script (the game's shape and hit boxes, and `remember` blocks whose values every level sees as variables).
- The JetLag editor has block definitions with slots, variants (`repeat` and `if` are a different type inside a `when`), named actors (`name` and `ref` fields), and a `when` block whose slot is deferred.
  Its interpreter keeps the actors in a registry in the level's own storage, and a name with several actors is a group.

What the editor does not do yet with the contract:
- A slot's `deferred` flag, and its `min` and `max`, are read by nothing but the checker.
  A slot's label, fill, button, `baseFirst` and `numbered` are used, and so are its `provides` names: a `ref` menu inside the slot offers them first.
- The `assistant` part of a block type (its hint) is read by nothing: CADFly's assistant gets its words from CADFly's own table of commands (`cad/blocks.ts`), which the block definitions are made from.
- `ref` fields offer the names found in the program as a menu; `name` fields are typed.
- The program still has a required script called `build`: `rules.entry` is checked but the editor's functions use the name directly.
- The file extension, `.cadfly`, is the package's.
- Variable and script rewriting (`use`, `set`, `measure`) is CADFly's (`cad/programOps.ts`), but the package still has the expression language and the name rules.

## Open questions

- Should repeated actor names always mean a group, or should a block say whether it wants one actor or all of them?
- A mode is a list of palette entry ids (CADFly's also names the parts that its assistant writes as blocks of their own, such as `vertices` and `else`).
  Should the IDE have its own notion of a mode, or only take the entries a host offers?
- Where does a block's own state that the editor shows but the program does not keep (the show switches of a solid) live? They are fields of the solid for now, marked view-only.

## Settled

- Pop-out is in the first contract.
- The IDE does not show which block is running.
  JetLag runs its code in a simulator at 60 frames a second, and CADFly's blocks do not run once the model is made.
