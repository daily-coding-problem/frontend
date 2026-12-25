# Agent instructions

This repository has no hosted CI. Its merge check runs locally with Bellows, from a committed change:

```bash
bellows verify --repository daily-coding-problem/frontend --base origin/main --profile local
```

It installs with the frozen lockfile, type checks, runs the tests in `test/`, and builds the production site on Node 18 inside the Flox environment in `.flox/`. The profile sets placeholder Supabase settings; never put a real key in `.bellows.yml`, `.flox/` or any committed file.

`pnpm test` runs the tests alone.
