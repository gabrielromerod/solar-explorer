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
