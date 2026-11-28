# Riff

Beautifully designed React components with satisfying microinteractions.

[Live demos and interactive docs](https://sarthakmishra.com/riff-ui) · [Introduction](docs/index.md) · [Installation](docs/installation.md) · [Theming](docs/theming.md)

## Quickstart

Install directly from this GitHub repository with the [shadcn CLI](https://ui.shadcn.com/docs/cli):

```sh
npx shadcn@latest add SarthakMishra/riff-ui/file-tree
```

Or register the `@riff` namespace once in `components.json`:

```json
{
  "registries": {
    "@riff": "https://sarthakmishra.com/riff-ui/r/{name}.json"
  }
}
```

```sh
npx shadcn@latest add @riff/file-tree
```

Each component writes a `.tsx` file and a scoped `.css` file (`@layer components`, `riff-*` classes) that reads [custom properties](docs/theming.md) with system-colour fallbacks.

## Components

| Component | Description | Source | Live |
| --- | --- | --- | --- |
| [Table of contents](docs/components/table-of-contents.md) | Section links on an angled rail that highlights the sections on screen. | [tsx](components/table-of-contents.tsx) · [css](components/table-of-contents.css) | [Preview](https://sarthakmishra.com/riff-ui/components/table-of-contents) |
| [Mermaid diagram](docs/components/mermaid-diagram.md) | Renders Mermaid code as a themeable SVG on a scrollable dot-grid board. | [tsx](components/mermaid-diagram.tsx) · [css](components/mermaid-diagram.css) | [Preview](https://sarthakmishra.com/riff-ui/components/mermaid-diagram) |
| [Before/after](docs/components/before-after.md) | Compare two images by dragging a divider, with keyboard support. | [tsx](components/before-after.tsx) · [css](components/before-after.css) | [Preview](https://sarthakmishra.com/riff-ui/components/before-after) |
| [Steps](docs/components/steps.md) | Numbered steps joined by a rail that fades out at the end. | [tsx](components/steps.tsx) · [css](components/steps.css) | [Preview](https://sarthakmishra.com/riff-ui/components/steps) |
| [Timeline](docs/components/timeline.md) | Dated entries on a rail that highlights the entry being read. | [tsx](components/timeline.tsx) · [css](components/timeline.css) | [Preview](https://sarthakmishra.com/riff-ui/components/timeline) |
| [Dock](docs/components/dock.md) | Horizontal app dock with magnification, a gliding label and a launch bounce. | [tsx](components/dock.tsx) · [css](components/dock.css) | [Preview](https://sarthakmishra.com/riff-ui/components/dock) |
| [Search dialog](docs/components/search-dialog.md) | Command-K dialog that searches a Pagefind index, with keyboard navigation. | [tsx](components/search-dialog.tsx) · [css](components/search-dialog.css) | [Preview](https://sarthakmishra.com/riff-ui/components/search-dialog) |
| [Video player](docs/components/video-player.md) | Video with custom controls, a seek preview, captions, speeds and shortcuts. | [tsx](components/video-player.tsx) · [css](components/video-player.css) | [Preview](https://sarthakmishra.com/riff-ui/components/video-player) |
| [Carousel](docs/components/carousel.md) | Looping image carousel with arrows, dots, swipe and per-slide captions. | [tsx](components/carousel.tsx) · [css](components/carousel.css) | [Preview](https://sarthakmishra.com/riff-ui/components/carousel) |
| [Hover preview](docs/components/hover-preview.md) | List whose rows show a floating image card that trails the cursor. | [tsx](components/hover-preview.tsx) · [css](components/hover-preview.css) | [Preview](https://sarthakmishra.com/riff-ui/components/hover-preview) |
| [Robot avatar](docs/components/robot-avatar.md) | Robot face that watches the pointer, blinks, dozes and reacts to presses. | [tsx](components/robot-avatar.tsx) · [css](components/robot-avatar.css) | [Preview](https://sarthakmishra.com/riff-ui/components/robot-avatar) |
| [Dot rings](docs/components/dot-rings.md) | Concentric rings of dots that shrink away from the cursor and ease back. | [tsx](components/dot-rings.tsx) · [css](components/dot-rings.css) | [Preview](https://sarthakmishra.com/riff-ui/components/dot-rings) |
| [File tree](docs/components/file-tree.md) | Composable, nestable file tree whose folders unfold and fold smoothly. | [tsx](components/file-tree.tsx) · [css](components/file-tree.css) | [Preview](https://sarthakmishra.com/riff-ui/components/file-tree) |

## License

[MIT](LICENSE)
