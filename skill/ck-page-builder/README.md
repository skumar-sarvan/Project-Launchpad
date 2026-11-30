# ck-page-builder

A skill that lets an AI build Angular pages from a prompt, using only `@ck-core/ck-controls` 22.3.3. It asks the right questions first, agrees a short spec, then builds and checks the code.

Owner: Designpluz. Version: 0.2.0 (draft). Part of Launchpad, see `docs/LAUNCHPAD-PLAN.md`.

0.2.0 comes from running the skill six times as six different developers. See `trials/` at the workspace root. The pages produced have not been compiled yet.

## Where the developer types the prompt

| Tool | Where | Setup |
| --- | --- | --- |
| Claude Code in VS Code | The Claude chat panel | Copy this folder to `.claude/skills/ck-page-builder/` in the project |
| Claude Code in a terminal | The `claude` command | Same folder |
| Cursor | The Cursor chat | Use `SKILL.md` and `playbooks/` as a rule file in `.cursor/rules/`, and keep `reference/` in the project so the rule can point to it |
| Launchpad wizard (future) | A separate chat window inside the wizard | See below |

Example prompt:

> Build a customer onboarding page. Multi-step form with personal details, business details (ABN) and a review step.

The AI then asks its questions, shows a spec, and waits for a yes before writing code.

## Folder

```
ck-page-builder/
 ├─ SKILL.md            workflow, rules, known CK quirks
 ├─ playbooks/          questions per page type, field mapping, spec template,
 │                      ux-standards.md (how pages look and behave), known-gaps.md (agreed fallbacks)
 ├─ templates/          page styles and the unsaved-changes guard, copied into a project if missing
 ├─ checklist.md        checks after writing code
 └─ reference/          the CK wiki (22.3.3), copied from wiki.zip (plus _meta/inventory.json for the checker)
```

## How the future Launchpad chat will use it

The skill is plain text on purpose. The Launchpad wizard's chat window will load the same files, so there is one brain and many doors.

| Skill part | Used by the wizard as |
| --- | --- |
| `SKILL.md` | The assistant's system instructions |
| `reference/` | The knowledge pack (later generated from the package typings) |
| `playbooks/` | The question flows. Each question has an ID, a default and options, so the wizard can show them as a form instead of free text |
| `spec-template.md` | The "confirm the plan" screen, shown before any code is written |
| `checklist.md` | The checks the Launchpad server runs on generated code, plus the diff approval |

Keep these rules when editing, so the wizard can reuse the files:
- Do not mention a specific tool (Claude Code, Cursor) inside `SKILL.md` or the playbooks. Say "the developer".
- Keep questions in tables with ID, question, options and default.
- Keep one fact in one place. Link to `reference/` instead of copying it.

## Updating the CK reference

`reference/` is a copy of the CoreKit wiki for 22.3.3. When `ck-controls` changes, replace the files and update the version in this README and `SKILL.md`. Do not edit the wiki pages by hand here. Fix them in the wiki source.

## Known gaps

- `@ck-core/ck-auth` and `@ck-core/ck-grid` are not in the wiki. Login pages and data grids need their docs.
- Some wiki pages are thin generated scaffolds (for example `ck-button`).
- Forms, multi-step forms and lists have been built in trials. Detail, dialog, login and settings pages have shorter playbooks in `playbooks/other-pages.md` and have not been trialled (the booking settings trial covers a settings-style page).
- The trial pages have not been compiled. Several behaviours are unconfirmed on 22.3.3. They are listed in `trials/README.md`.
- No colour or spacing token list exists yet. Pages use Bootstrap 5.3 variables and utility classes until the skeleton defines its own.
- Not yet tried by real developers. The next step is the paper test with a junior, a mid-level and a senior developer.
