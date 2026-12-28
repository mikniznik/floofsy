<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-white.svg">
    <img src="docs/logo-black.svg" alt="Floofsy" height="72">
  </picture>
</h1>

A maker of plush creatures that move, in the browser. Pick a shape, a material, a colour and eyes, stroke the creature with a finger, and save a picture.

**[floofsy.app](https://floofsy.app)**

![A furry yellow telephone handset with big eyes, standing by a desk lamp, and the controls of Floofsy](docs/floofsy.jpg)

- 25 shapes, 8 materials (fur in three lengths, curls, knit, corduroy, balloon, clay, glass, clear glass), 12 colours, 6 kinds of eyes
- A desk lamp with bulbs in six colours. It lights the creature and the room
- The dice picks a whole creature. Undo brings the last one back, with the button or Ctrl Z
- PNG with the background, or transparent with single hairs and a soft shadow
- The creature is in the address of the page, so a link is a creature: `#v=1&shape=cat&material=cord&color=cobalt&eyes=wide`
- English and Polish. No account and no server: nothing you make leaves your device

## Run it

You need [Node](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

| Command                   | What it does                                           |
| ------------------------- | ------------------------------------------------------ |
| `npm run dev`             | the page with live reload                              |
| `npm run build`           | the finished site in `dist`                            |
| `npm run preview`         | shows `dist` with the security headers it is meant for |
| `npm run body <name>`     | makes the skin of a body from its numbers              |
| `npm run pictures <name>` | takes the picture of a body shown without 3D           |
| `npm run format`          | formats the code                                       |

`dist` is a static site for the root of a domain. Files in `assets` have a hash in their names and can be cached for good. The page works under a strict Content Security Policy, listed in `vite.config.js`: send the same headers from your host. The address of the site, used for sharing and the sitemap, is `homepage` in `package.json`.

## How it is built

| Folder      | What is there                                                    |
| ----------- | ---------------------------------------------------------------- |
| `src/core`  | draws and moves the creature. It knows nothing about the page    |
| `src/page`  | the page: drawer, buttons, address, undo, languages              |
| `src/parts` | what can be picked: bodies, materials, eyes, colours, bulbs      |
| `tools`     | the body maker, the picture maker and the additions to the build |

To add a body of your own, see [docs/bodies.md](docs/bodies.md).

The creature can stand on another page that is built with Vite:

```js
import { createPlush } from './core/plush.js';

const plush = createPlush(document.querySelector('canvas'), { shape: 'octopus', material: 'fur' });
await plush.start();
await plush.set({ color: '#5f59f2' });
const blob = await plush.exportPNG({ background: false });
```

- **Fur** is tens of thousands of ribbons drawn in one call. The skin is simulated on the graphics card, so hair hangs behind the movement and a stroke lays it down for a while.
- **Knit, curls and corduroy** are laid along the body, so stitches keep their size where it gets wider.
- **Glass** bends the room behind it and takes light from the lamp.
- **A transparent PNG** is the same picture drawn on black and on white. What differs is what shows through, so hair and glass keep soft edges on any ground. A picture cannot bend what will lie behind it, so transparent glass is only tinted and shiny.

## Limits

- It needs WebGL 2. Where there is none, the page shows pictures of the bodies.
- A slow device gets fewer and thicker hairs by itself.
- A body picked for the first time is a file of about 300 KB.

## Licence

[MIT](LICENSE). Pictures you make are yours. Work by others, with its licences, is listed in [public/licenses.txt](public/licenses.txt): three.js, the Figtree typeface and a few shader functions.
