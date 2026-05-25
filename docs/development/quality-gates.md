# Quality Gates

Run the foundation gate before opening or updating a PR:

```bash
pnpm check
```

The aggregate check runs lint, typecheck, Vitest, Prisma validation, and
production build. The individual commands are:

```bash
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm prisma:deploy
pnpm prisma:seed
pnpm lint
pnpm typecheck
pnpm test
pnpm prisma:validate
pnpm build
```

Docker portability checks:

```bash
docker build .
docker compose config
docker compose up -d postgres
docker compose ps
docker compose down -v
```

Playwright is configured for local smoke testing with `pnpm test:e2e`, and CI
also runs the mobile smoke suite after production build and deterministic V1
demo seeding. Local smoke uses `next dev`; CI keeps the production build as a
separate gate, starts an explicit development-auth smoke server with
`pnpm exec next dev`, then runs Playwright with `PLAYWRIGHT_SKIP_WEB_SERVER=true`
before the Docker and Docker Compose gates.

For dependency hygiene, run:

```bash
pnpm audit:prod
```
