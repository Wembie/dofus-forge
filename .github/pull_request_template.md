## What

<!-- What changed, in a few bullets. -->

## Why

<!-- The player problem it solves. Link the issue: "Closes #123". -->

## Tests

<!-- The checks you ran (pnpm build, pnpm lint, pnpm test, e2e) and any new tests. -->

## Screenshots

<!-- For UI changes: before and after, on desktop and on a phone. Delete this section otherwise. -->

## Checklist

- [ ] Player-facing text is in `public/locales/` for all four languages (`es`, `en`, `fr`, `pt`)
- [ ] New or changed behavior has tests
- [ ] No secrets, and nothing secret in a `VITE_` variable
- [ ] Database changes ship as an idempotent migration and are appended to `supabase/schema.sql`
