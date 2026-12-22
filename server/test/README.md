# server tests

[Tiếng Việt](README.vi.md)

Run with `bun test`. Services are tested with the fakes in `src/adapters/memory.ts`; `helpers.ts` builds them. `store.contract.test.ts` runs the same tests against the fake store and, with `TEST_DATABASE_URL`, against PostgreSQL. Test names are in English; expected user-facing text stays Vietnamese.
