import { routeDefaultFetchToGlobal } from '@todoist/sdk-core/testing'

// In production, requests without a `customFetch` go through sdk-core's
// default fetch, which on Node is undici's own `fetch`. msw intercepts the
// *global* `fetch`, not that separate undici instance, so route the suite's
// requests to the global `fetch` and msw then intercepts them as usual.
//
// This file is a global `setupFiles` entry, so it runs before every test file.

/**
 * Undoes the routing for the rest of the test file, for a file that drives the
 * real transport against a local server, such as
 * `src/transport/real-transport.test.ts`.
 */
export const useRealTransport = routeDefaultFetchToGlobal()
