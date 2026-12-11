# The connection widget on blocks.calliope.cc

Inside Calliope Campus the page around the editor connects the Calliope mini
(mini-connection-widget, USB and Bluetooth) and answers the editor's device
library, scratch-vm's `CalliopeRemote`, over `postMessage`. On its own address
(blocks.calliope.cc, blocks-dev.calliope.cc) the editor has no page around it,
so it brings the widget itself:

- **The widget's prebuilt script** (`connection-widget/connection-widget.js`,
  built from calliope-edu/mini-connection-widget with `pnpm build:bundle`)
  lies next to the root build. Only the root build has it; the Campus variant
  (`/editors/blocks/`) never loads it.
- **`src/lib/connection-widget.js`** loads it when the editor is not framed,
  puts the widget's connect button (top right), banner and dialogs on the
  page in the editor's language, and starts its in-page Blocks host with this
  build's runtime hexes (`static/microbit/blocks.hex`, `blocks-dal.hex`).
- **scratch-vm's `CalliopeRemote`** posts to its own window when not framed;
  the in-page host answers with the protocol Campus speaks
  (mini-connection-widget `src/host/blocks-in-page.ts`). So the editor works
  the same in both places: the banner offers to transfer the Blocks program
  when the mini has none or an old one, the mini 2 hints, "when connected".
- **`containers/blocks.jsx`** connects the Calliope mini extension on its own
  (as in Campus) and opens the widget's panel when the extension's status
  button is clicked, instead of Scratch's connection dialog.

Without the script (a local build without it) the editor runs without a
device; the console says so.

## Builds

The `calliope-build` workflow builds the script with the widget repository's
action (`calliope-edu/mini-connection-widget/.github/actions/bundle`) and
passes it to the root build as `CONNECTION_WIDGET_DIR`; `webpack.config.js`
copies it to `connection-widget/`. dev builds take the widget's newest commit
on `master`, live builds `CONNECTION_WIDGET_LIVE` (in the workflow). The
widget commit goes into `BUILD.json` (`widget`) and the version line.

## Locally

Build the script in a widget checkout and point the dev server at it:

```sh
cd ../mini-connection-widget && pnpm install && pnpm build:bundle
cd ../scratch-gui && CONNECTION_WIDGET_DIR=../mini-connection-widget/dist/bundle npm start
```
