# Design guide

[DESIGN.md](../DESIGN.md) holds the look: colors, type, controls, and charts. `src/styles/tokens.css` is where those values live in code. Change both together.

[User flow](design/user-flows.md) holds the order of the screens and what each one is for.

## Reviewing a screen

- It tells the user something the bill doesn't.
- A 15-year-old can explain it after one read.
- It has one main action.
- Estimated numbers say "Estimated", and their source is one tap away.
- It works at 320, 375, 768, and 1280 px, in light and dark, with a keyboard.
- Loading, empty, and failed states are designed, not leftovers.

## Reviewing the live flow

Compare the [upload screen](showcase/start.png), [sample roof](showcase/roof.png) and [mobile report](showcase/phone.png). Use the illustrated example for screenshots. Keep real addresses, roof images, bill details and email links out of public assets.

The file picker should explain the digital PDF limits before selection. A rejected file leaves the picker available. The roof screen explains how the estimate helps compare upgrades, allows keyboard adjustment and provides a manual alternative. Show the source of a measured value separately from a modeled result.
