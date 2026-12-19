import { withRetry, withTimeout } from '@todoist/sdk-core'
import type { CustomFetch, HttpResponse } from '../types/http'
import { headersToRecord } from '../utils/headers'
import { resolveFetch } from './default-fetch'

/** How a request that got no response is retried. */
export type RequestRetryOptions = {
    /** How many times to send it again. sdk-core's default is 3. */
    retries?: number
    /** The wait before each retry, in milliseconds, given its number (from 1). */
    retryDelay?: (retryNumber: number) => number
}

/**
 * Sends a request, retrying it when it gets no response: a connection that
 * fails or drops, or an attempt that times out. sdk-core's `withRetry` decides
 * which (a write is retried only when it carries an `X-Request-Id`) and waits
 * longer before each attempt. Error statuses aren't retried.
 *
 * An error status rejects with an error carrying its `status` and `data`. A
 * request that got no response rejects with sdk-core's `NetworkError`, which
 * gives the reason and the number of attempts.
 */
export async function fetchWithRetry<T = unknown>(args: {
    url: string
    options?: RequestInit & { timeout?: number }
    retryConfig?: RequestRetryOptions
    customFetch?: CustomFetch
}): Promise<HttpResponse<T>> {
    const { url, options = {}, retryConfig = {}, customFetch } = args

    // Each attempt gets its own timeout from `options.timeout`, none when it is
    // unset, and the timeout covers reading the body too.
    const send = withRetry(withTimeout(resolveFetch(customFetch)), {
        retries: retryConfig.retries,
        delay: retryConfig.retryDelay,
    })

    const fetchResponse = await send(url, options)

    // Check if the response is successful
    if (!fetchResponse.ok) {
        const errorMessage = `HTTP ${fetchResponse.status}: ${fetchResponse.statusText}`
        const error = new Error(errorMessage) as Error & {
            status: number
            statusText: string
            response: HttpResponse<unknown>
            data?: unknown
        }

        error.status = fetchResponse.status
        error.statusText = fetchResponse.statusText
        error.response = {
            data: undefined, // Will be set below if we can parse the response
            status: fetchResponse.status,
            statusText: fetchResponse.statusText,
            headers: headersToRecord(fetchResponse.headers),
        }

        // Try to get response body for error details
        try {
            const responseText = await fetchResponse.text()
            let responseData: unknown
            try {
                responseData = responseText ? JSON.parse(responseText) : undefined
            } catch {
                responseData = responseText
            }
            error.data = responseData
            error.response.data = responseData
        } catch {
            // If we can't read the response body, that's OK
        }

        throw error
    }

    // Parse response
    const responseText = await fetchResponse.text()
    let data: T
    try {
        data = responseText ? (JSON.parse(responseText) as T) : (undefined as T)
    } catch {
        // If JSON parsing fails, return the raw text
        data = responseText as T
    }

    return {
        data,
        status: fetchResponse.status,
        statusText: fetchResponse.statusText,
        headers: headersToRecord(fetchResponse.headers),
    }
}
