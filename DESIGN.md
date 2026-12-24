---
name: Solar Explorer
description: A home people build with their answers, beside a narrow panel of questions.
colors:
  orange: '#F96302'
  stage: '#17191B'
  stage-raised: '#212427'
  page: '#FFFFFF'
  wash: '#F4F1EC'
  ink: '#17191B'
  muted: '#5C5F62'
  solar: '#F2B705'
  steel: '#7D8A94'
  error: '#B3261E'
typography:
  body:
    fontFamily: Archivo Variable
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: Archivo Variable
    fontSize: 36px
    fontWeight: 650
    lineHeight: 1.12
  price:
    fontFamily: Archivo Variable
    fontSize: 40px
    fontWeight: 800
    lineHeight: 0.95
rounded:
  control: 4px
components:
  button-primary:
    backgroundColor: '{colors.orange}'
    textColor: '#FFFFFF'
    rounded: '{rounded.control}'
  price-tag:
    backgroundColor: '{colors.orange}'
    textColor: '{colors.stage}'
    typography: '{typography.price}'
---

# Design guide

The look mixes the calm of the Tesla app with the directness of a Home Depot
shelf. It borrows ideas only. Never copy their logos, photos, fonts or text.

[`src/styles/tokens.css`](src/styles/tokens.css) holds every color and size for
light and dark mode. Change it and this file together.

## The home

A 3D house sits on a dark stage. Panels, a car and a battery appear on it as
people answer. The pictures are in `src/assets/home/`, one for each combination,
by day and in the evening. On the summary, thin lines connect the house to real
answers and the current SCE price.

On the roof step, a Google satellite map takes the place of the house. An orange
box marks the roof to check, and yellow outlines show the panels Google found.
Never cover Google's logo or credits.

## Layout

- Every question and report tab fits without scrolling from 360 × 640 up. Tests
  check 1280 × 720, 1024 × 768 and 375 × 667. Cut words before shrinking text.
- The header, with the current price, and the footer stay put. Long text, such as
  the terms, scrolls between them.
- Wide screens put the house on the left. The questions or the report are on the
  right. On the summary, the address sits above a smaller house and the other
  answers sit on it or below it.
- Phones put the house above the questions, and it shrinks to make room for them.
  On the summary, the house and the answers have their own Home tab.
- The button that continues is always visible. Put short answers side by side, and
  explain an answer after it is chosen.
- Below 480 px of height, such as a phone on its side or 400% zoom, the whole
  page scrolls instead.

## Color

- Orange marks the main action, the current price, peak hours and savings. Use one
  main action per screen.
- White on orange is 3.08:1, so only use it for bold text of 19 px or more. Use
  the stage color for smaller text on orange, at 5.72:1.
- Yellow is only for solar, and steel is for cheaper hours. Always add a label.

## Type

Archivo is the only typeface. Titles use its normal width. Prices and offers use
its condensed width at 800, like a store sign.

## Controls

- Corners are 4 px. Buttons, boxes and fields are at least 44 px tall.
- A chosen answer gets a dark border and an orange corner with a check.
- Use native radios, checkboxes, number fields and dialogs.
- Savings appear as price tags, with the math one tap away.
- **How we got this** opens the inputs, the formula and the sources of a result.
- When a report tab has more than fits, a row of buttons switches between its
  parts. Wide screens show the first part all the time.

## Charts

- Charts are plain SVG or HTML in `src/summary/Charts.tsx` and `DayCycle.tsx`.
  Each one has its numbers as text too, in labels, a table or a description.
- Orange is the expensive part or the result to look at. Steel is everything
  else. Yellow is only for solar.
- Estimates are dashed or say "Estimated". A month without a bill is an empty
  slot marked "No bill", and lines never cross it.
- The day chart is one slider. Arrow keys move it 15 minutes at a time.

## Words and numbers

- Say what happened and what to do next. Use sentence case.
- Every screen tells the user something the bill doesn't.
- Label estimates and assumptions on the screen itself.

## Motion

A new picture of the house fades in over 450 ms. Skip motion when the user asks
for less.
