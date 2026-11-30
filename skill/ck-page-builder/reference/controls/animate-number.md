# [animateNumber]

> Package: `@ck-core/ck-controls@22.3.3`  
> Source: `src/lib/directive/milestone-directive.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `[animateNumber]` |
| **Class** | `AnimateNumberDirective` |
| **CVA** | No |
| **Standalone** | No — exported by `CkControlsModule` |
| **Module** | Import `CkControlsModule` |

### Purpose

Animates the host element’s text content from its previous numeric value to a new target value (count-up / count-down).

### When to use

- Dashboard counters, milestone totals, animated statistics.

### When not to use

- Non-numeric text, or when animation is unnecessary.

### Limitations

- Respects `prefers-reduced-motion: reduce` (jumps to the final value).
- Medicare / form validation: **Not supported** (display directive only).

---

## B. Installation and setup

Import `CkControlsModule`. No extra providers.

---

## C. Inputs and properties

| Property | Type | Required | Default | Description |
|---|---|---|---|---|
| `animateNumber` | `number` | No | `0` | Target value to animate to (`@Input('animateNumber')`). |
| `duration` | `number` | No | `500` | Animation duration in milliseconds. |
| `showDecimal` | `boolean` | No | `true` | `true`: two decimal places; `false`: whole numbers. |

---

## D. Outputs and events

| Event | Payload type | Notes |
|---|---|---|
| — | — | No outputs. |

---

## E. Patterns and validation

**Not supported** — display-only directive.

---

## F. Practical implementation examples

### 1. Basic usage

```html
<span [animateNumber]="total" [duration]="800" [showDecimal]="false"></span>
```

```ts
total = 1250;
```

### 2–8. Forms / validation / API

Not a form control. Bind any numeric expression to `[animateNumber]`.

---

## G. Styling and customisation

Style the host element with your own CSS. No CoreKit-specific CSS variables on this directive.

---

## H. Technical behaviour

- Runs the animation outside Angular’s zone for performance; updates the DOM text directly.
- Cancels the previous `requestAnimationFrame` loop when the target changes or the directive is destroyed.

---

## I. Troubleshooting and testing

| Symptom | Fix |
|---|---|
| No animation | Check `prefers-reduced-motion`; verify `newValue` changes |
| Wrong decimals | Set `[showDecimal]="false"` for integers |

### Suggested tests

1. Host text reaches the target value.
2. Reduced-motion path sets the final value immediately.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
