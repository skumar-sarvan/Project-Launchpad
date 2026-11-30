# Page spec template

Fill this in with the developer's answers, in plain language. Show it and wait for a clear "yes" before building. Once approved, save it in the project as `docs/page-specs/<page-name>.md`.

```markdown
# Page spec: <page name>

Status: Draft / Approved on <date> by <developer>
Page type: single form / multi-step form / list / detail / dialog / login / settings
Route: <path>
Based on: <existing page followed as a pattern, if any>

## Purpose
<One or two sentences: who uses it and what for.>

## Layout and flow
<Single page, or the steps in order with a name for each. Where the user goes after saving.>

## Fields
<One table per step if multi-step.>

| Field | Type | CK control | Required | Rules | Notes |
| --- | --- | --- | --- | --- | --- |
| Email | email | ck-input type=email | Yes | Email format | |

## Validation across fields or with the server
<List, or "None".>

## Data
| What | API call | Model |
| --- | --- | --- |
| Load | GET <endpoint> | <type> |
| Save | POST or PUT <endpoint> | <type> |

If an endpoint is not known yet: say "Placeholder service method, to be connected".

## Behaviour
- Unsaved changes warning: yes / no
- Confirmations: <list>
- Success message: <text>
- Failure handling: <text>
- Who can see it: <rule>

## Not covered by CK
<Each gap with the choice the developer made, or "None".>

## Files to be created or changed
<List of files with one line each.>

## Tests
<List of what will be tested.>

## Open items
<Anything still unknown.>
```

## Rules for the spec

- Keep it to one page where you can.
- Use the developer's own words for names where possible.
- Every field must have a CK control, or be listed under "Not covered by CK".
- If something is unknown, write it in "Open items". Never fill it in with a guess.
