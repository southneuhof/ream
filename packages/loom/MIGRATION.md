# Migrate from Loom 2.x to 3.0.0

Import UI controls from `@southneuhof/loom-m3-vue`. Keep Loom resources,
views, forms, `DialogForm`, `ConfirmationDialog`, and `Icon` imports.

| 2.x | 3.0.0 |
|---|---|
| `Button kind="button"` | `Button`, `#leading`, `#trailing`, `type="submit"` |
| `Button kind="icon"` | Named `IconButton`, default icon slot, `#selected`, `variant="standard"` |
| `Button kind="split"` | `SplitButtonMenuItem` in `SplitButton #menu`; use `#primary` for native submit |
| `color="error"`, `href` | `tone="error"`, `as="a"` with `href` |
| Card `color` or `container-role` | `filled`, `outlined`, or `elevated`; add surface and spacing classes |
| Status `Chip` | Loom `StatusChip` with `color` and `variant`; load `@southneuhof/loom-m3-core/styles/semantic-extension.css` for extra semantic colors |
| Filter or tag `Chip` | M3 `Chip variant="filter"` or `variant="input"`; use `removable` and `@remove` for tags |
| `Dialog`, `Dialog/*` | `DialogTrigger`, `DialogContent`, title, description, footer, `v-model:open` |
| `Drawer` | `Sheet`, `SheetTrigger`, `SheetContent side` |
| `Popover`, `Tooltip` | Compound parts, `PopoverAnchor`, `TooltipProvider` |
| `Menu`, `ContextMenu` | Compound parts and item `@select` |
| `Disclosure`, `DisclosureGroup`, `Accordion` | `AccordionItem`, `AccordionTrigger`, `AccordionContent` |
| `ListItem`, `Skeleton` | M3 versions; `ListItem as` for semantics |
| `Switch` | M3 standalone; Loom `SwitchInput` or `switch` renderer in forms |
| `Spinner` | Loom `Loader`, `variant="circular"` for circular progress |
| `Tabs` | Loom `ViewTabs` for view switches or routes; M3 `Tabs` for compound local tabs |
