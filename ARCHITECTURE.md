# Architecture (draft)

This is the vocabulary and the contracts we have agreed on so far.
Nothing here is final, and the code does not follow it yet.

## The parts

- **IDE**: the shared core.
  The editor, its layout, the editing operations, undo, the palette, themes, and the assistant's mechanism.
  It places the runner's view on the page (docked, collapsed, full screen, or popped out).
  It does not know what a block means.
- **Block definitions**: what block types exist and how they compose.
  Each type has an id, a word, its fields, what it may hold, and its category.
  Program-level rules are here too, such as a required entry script.
  Categories are an ordered list with a label and a color token name.
  There is no per-block color.
- **Expression language**: the grammar and checker for the expressions that fields hold.
  The IDE uses it to check fields, and a runner uses it to evaluate them.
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

- Block definitions, the expression language and the program are the base.
- The IDE depends on the base.
- A runner depends on the base.
- A host depends on all of them.
- The IDE never imports a runner, and a runner never imports the IDE.

## Open questions

- None at the moment.

## Settled

- Pop-out is in the first contract.
- The IDE does not show which block is running.
  JetLag runs its code in a simulator at 60 frames a second, and CADFly's blocks do not run once the model is made.
