# Testing Guide

## Running Tests

Unit tests:
```bash
npm test
```

E2E tests:
```bash
npm run test:e2e
```

Coverage:
```bash
npm run test:coverage
```

## Test Structure
- `tests/` - Vitest (`hooks/`, `components/`, `lib/`, `unit/`, `contracts/`, `integration/`, `security/`, `scripts/`...)
- `src/**/*.test.ts(x)` and `src/**/__tests__/` - Vitest next to the code
- `src/tests/` - cross-module guards
- `e2e/` - Playwright specs (`*.spec.ts`)
- `supabase/functions/**` - mostly Deno tests (`deno test`); a few Vitest files are listed one by one in
  `vitest.config.ts`
- `tests/sql/` - database tests on a throwaway Postgres (`npm run test:*:postgres`)

## Writing Tests
Always include:
- Setup/teardown
- Edge cases
- Error handling
- Accessibility checks
