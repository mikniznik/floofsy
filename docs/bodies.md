# Add a body

A body is a folder in `src/parts/bodies`. A new folder is picked up by itself: the drawer, the dice and the links know it from its name.

| File          | What it is                                                                 |
| ------------- | -------------------------------------------------------------------------- |
| `index.js`    | how the body is built and how it moves, in numbers                         |
| `body.bin`    | its skin, made from `index.js` by `npm run body <name>`                    |
| `icon.svg`    | its drawing in the drawer: one `<svg>` of plain paths, the page colours it |
| `poster.webp` | the picture shown where there is no 3D, by `npm run pictures <name>`       |

## Step by step

1. Copy the folder `src/parts/bodies/cactus` to a new one, for example `src/parts/bodies/ghost`. Use small letters and no spaces: the folder name is the name in links.
2. Change `index.js` as below, and `icon.svg`.
3. Run `npm run body ghost`. It takes about ten seconds and writes `body.bin`. Run it again after every change of the shape. Moves do not need it.
4. Run `npm run dev`, open the page and pick your body.
5. Run `npm run build` and then `npm run pictures ghost` to take the poster. This step needs Chrome.

## index.js

```js
import { limb, tip, EYE } from '../../../core/limb.js';

export default {
  order: 26, // place in the list
  group: 'critters', // critters, animals or things
  name: 'Ghost',
  names: { pl: 'Duch' },
  turn: -10, // degrees it turns from the camera when it comes
  eye: [0, 0.72, 0.085], // middle between the eyes x, y, and half the distance between them
  eyeSize: EYE, // half width, half height, depth
  floor: 0.045, // how round the edge at the table is
  soft: 0.07, // how far limbs melt into each other
  branches: [
    limb(
      6, // joints of this limb. All limbs together have at most 24
      [
        [0, 0.11, 0, 0.26], // x, y, z, radius
        [0, 0.45, 0, 0.23],
        [0, 0.8, 0, 0.21],
      ],
      // where the far end goes in a mood: x, y, z, how much thicker
      { listen: [0.035, 0.035, 0], think: [-0.035, 0, 0], laugh: [0, -0.03, 0, 0.03] },
    ),
  ],
  moves: {
    listening: (p, t) => tip(p, 0, 0.012 * Math.sin(t * 2), 0),
  },
};
```

The table is `y = 0` and the face looks at `+z`. The whole body has to fit between x -0.8 and 0.7, y 0 and 1.2, z -0.55 and 0.55.

The first limb is the trunk. Other limbs hang on it with `{ on: 0 }` as the fourth argument of `limb`, legs with `leg(n, points)`.

`moves` are small moves of this body only, one function for each mood (`resting`, `listening`, `thinking`, `laughing`). `p` holds the points of every limb at this moment and is changed in place, `t` is the time in seconds, and `e` (laughing only) how strong the laugh is just now. `tip` moves the end of a limb and takes the rest along, `move` moves all of it.

## More to build with

| Field     | What it adds                                                         | See              |
| --------- | -------------------------------------------------------------------- | ---------------- |
| `puffs`   | balls that swell the skin                                            | `cloud`          |
| `tubes`   | skin along a line without joints of its own                          | `cat`, `purse`   |
| `plates`  | cushions: a closed outline, filled                                   | `heart`, `book`  |
| `round`   | a form turned on a wheel                                             | `pot`            |
| `domes`   | caps                                                                 | `clock`          |
| `slab`    | a tilted board with keys                                             | `laptop`         |
| `lid`     | a cap that is not melted into the rest, with `split` between the two | `pot`            |
| `feet`    | flat discs                                                           | `arch`           |
| `pleats`  | folds around a neck                                                  | `purse`          |
| `patches` | parts in another colour                                              | `cat`, `panda`   |
| `nose`    | a nose. The fields of animals are described in `src/parts/animal.js` | `dog`, `bear`    |
| `laugh`   | how it laughs: `back`, `shake`, `press`, `hop`, 1 is the usual       | `cactus`         |
| `short`   | shorter hair, for small bodies                                       | `book`, `bear`   |
| `wide`    | eyes further apart when they are large                               | `cat`            |
| `tall`    | how high it reaches when it moves, if higher than at rest            | `walker`         |
| `room`    | more room beside and above it                                        | `clock`, `heart` |
