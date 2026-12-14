---
version: alpha
name: Solar Explorer
description: Web theme. Penpot review pending.
colors:
  surface: '#FFFFFF'
  on-surface: '#202124'
  primary: '#AA3900'
  on-primary: '#FFFFFF'
  solar: '#FF791B'
  on-solar: '#202124'
  error: '#A32424'
typography:
  body:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  estimate:
    fontFamily: system-ui
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1.25
spacing:
  small: 8px
  medium: 16px
  large: 32px
rounded:
  control: 3px
components:
  month-selected:
    backgroundColor: '{colors.solar}'
    textColor: '{colors.on-solar}'
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.on-primary}'
    rounded: '{rounded.control}'
    padding: '{spacing.medium}'
---

## Overview

Draft for [Penpot review](docs/design.md). Help homeowners answer two questions
at a glance. How much electricity could this system generate in a year? How
does that change from month to month?

## Colors

Use [global CSS tokens](src/styles/tokens.css) for both themes. Pair burnt orange actions with white labels, and use bright orange for the solar mark, rules and peak usage. Use a charcoal header and condensed uppercase page titles. Explain errors in words alongside the field. Mark selected controls with text, shape or a native checked state.

Import styles through [the global entry point](src/index.css). Share component rules in the base stylesheet. Keep screen layout in the report and EV stylesheets. Keep literal breakpoints in media queries and calculate chart dimensions from data.

## Typography

Use the estimate style for the annual total. Keep the unit next to the value.
Use body text for inputs, assumptions, and monthly values.

## Layout

Group labels and fields with small gaps. Use medium gaps between fields and
large gaps between sections. On narrow screens, stack the annual estimate,
system assumptions, and monthly breakdown in that order.

## Shapes

Use the control radius for fields and buttons. Keep chart bars square at the
baseline so their starting point is easy to compare.

## Voice & Content Strategy

Describe production as an estimate. Distinguish system capacity (kW) from
electricity generated (kWh). For example, “Estimated annual production for
a 5 kW system” introduces an output measured in kWh.

## Components

- **Primary button** — Use “Calculate production” for the first estimate and
  “Recalculate” after edits. Keep keyboard focus visible.
- **Monthly chart** — Label the months and units. Provide the same values in
  a table so users can read exact figures without hovering.
- **Error message** — Preserve inputs and offer a specific next step, such as
  “We couldn’t find that location. Check the spelling and try again.”
