import { fromCustomFetch, getDefaultFetch, type Fetch } from '@todoist/sdk-core'
import type { CustomFetch } from '../types/http'

/**
 * How long an idle connection stays open, in milliseconds. Undici needs a
 * positive value, so 1ms effectively turns keep-alive off: a short-lived CLI
 * process doesn't stay open waiting on idle sockets.
 */
export const KEEP_ALIVE_TIMEOUT_MS = 1

/**
 * The fetch requests go through when the client has no `customFetch`:
 * sdk-core's default. On Node it is undici's own `fetch`, which honours the
 * `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY` environment variables and decodes
 * compressed bodies. Elsewhere it is the global `fetch`.
 */
const defaultFetch = getDefaultFetch({ keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS })

/** The fetch a request goes through: the client's `customFetch`, or the default one. */
export function resolveFetch(customFetch: CustomFetch | undefined): Fetch {
    return customFetch ? fromCustomFetch(customFetch) : defaultFetch
}
