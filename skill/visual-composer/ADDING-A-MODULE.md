# Adding or updating a module in this skill

Use this whenever a new module is introduced to the composer, or an existing one changes. The skill grows by **group**: one file per palette group in `reference/`.

## Steps

1. **Find the group.** Use the module manifest's `group` (admin `cms-modules/<id>/admin.module.ts`) or the `EL_GROUPS` entry for core blocks.
   - Group already has a file: add a new `## <type_key> (<Label>)` section to that file. Keep sections in the same order as the palette.
   - New group: create `reference/<group-name>.md` starting with `# Group: <Name>` and add a row to the table in [INDEX.md](INDEX.md).
2. **Fill the section** from the module's `definition.ts` (or `CORE_EL_DEFS`). Record, in this order:
   - Type key and label, and "module pack" if it is registered in `cms-modules/registry.ts`.
   - Fields (key, type, options), the defaults, and hidden defaults the storefront reads.
   - JSON shape of any list field (the item keys).
   - Legacy keys it replaces or migrates.
   - Helper util file names, and the storefront host, theme or parser files.
3. **Update INDEX.md**: add the module to its group row, and add a line to the change log with the date.
4. **Update SKILL.md only if the system changed** (new field type, new shared field set, new container mode, new save rule). Do not put per-module detail there.
5. **Keep it neutral.** No client project names, logos, addresses, phone numbers or emails. Use `acme` style examples.

## Template for a module section

```md
## my_block (My Block) — module pack
- Manifest: group `Components`, wide fields `[...]`, canvas shows live preview or feed chip.
- Fields: `key` (type, options)...
- Defaults: `key 'value'`...
- Item JSON: `id`, `...`.
- Replaces / migrates: ...
- Utils: `wpb-my-block.util.ts`. Storefront: `cms/elements/my-block/`, `cms-modules/my-block/storefront.module.ts`.
```

## Updating an existing module

Edit its section in place and add a change-log line. If a data key was renamed, keep the old key listed under "Replaces / migrates".

## Prompt to ask Claude for this

"Update the visual-composer skill for the new module `<id>` in `<path to the repo>`." Claude should read the module's `definition.ts` and `admin.module.ts`, then follow the steps above.
