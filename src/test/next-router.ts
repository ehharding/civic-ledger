/**
 * Shared `next/navigation` mock for route tests that render a client component needing a router — the bill routes'
 * Congress switcher, which navigates on change. jsdom has no App Router mounted, so the real `useRouter` throws.
 *
 * Only `useRouter` is replaced. `notFound` and everything else stay real, since route tests depend on them throwing
 * exactly what Next throws (see `next-not-found.ts`). A test that asserts on
 * navigation — `congress-switcher.test.tsx` — mocks the module itself with a spy instead.
 *
 * `vi.mock` is hoisted above imports, so a test loads this from inside its factory:
 *
 * ```ts
 * vi.mock("next/navigation", async (importOriginal): Promise<typeof import("next/navigation")> =>
 *   (await import("@/test/next-router")).withStubRouter(importOriginal),
 * );
 * ```
 */
import type * as Navigation from "next/navigation";

/** The `next/navigation` module's shape. */
type NavigationModule = typeof Navigation;

/** Does nothing; every router method resolves to it, since nothing a route test renders is expected to navigate. */
const noop: () => void = (): void => {};

/**
 * Builds `next/navigation` with a `useRouter` that returns an inert router.
 *
 * @param importOriginal - Vitest's loader for the real module, as passed to a `vi.mock` factory.
 * @returns The real module, with `useRouter` replaced.
 */
export async function withStubRouter(importOriginal: () => Promise<NavigationModule>): Promise<NavigationModule> {
  const actual: NavigationModule = await importOriginal();

  return {
    ...actual,
    useRouter: (): ReturnType<NavigationModule["useRouter"]> => ({
      push: noop,
      replace: noop,
      prefetch: noop,
      back: noop,
      forward: noop,
      refresh: noop,
      // Next reads this only as a React `key` to drop segment state across fresh navigations. Nothing here navigates,
      // so a constant is the honest stand-in: it says "same segment throughout", which is what actually happens.
      bfcacheId: "test-bfcache-id",
    }),
  };
}
