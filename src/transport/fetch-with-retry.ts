import { withTimeout } from '@todoist/sdk-core'
import type { CustomFetch, HttpResponse, RetryConfig } from '../types/http'
import { isNetworkError } from '../types/http'
import { headersToRecord } from '../utils/headers'
import { resolveFetch } from './default-fetch'

/**
 * Default retry configuration matching the original axios-retry behavior
 */
const DEFAULT_RETRY_CONFIG: RetryConfig = {
    retries: 3,
    retryCondition: isNetworkError,
    retryDelay: (retryNumber: number) => {
        // First retry: immediate (0ms delay)
        // Subsequent retries: 500ms delay
        return retryNumber === 1 ? 0 : 500
    },
}

/**
 * Performs a fetch request with retry logic and timeout support
 */
export async function fetchWithRetry<T = unknown>(args: {
    url: string
    options?: RequestInit & { timeout?: number }
    retryConfig?: Partial<RetryConfig>
    customFetch?: CustomFetch
}): Promise<HttpResponse<T>> {
    const { url, options = {}, retryConfig = {}, customFetch } = args
    const config = { ...DEFAULT_RETRY_CONFIG, ...retryConfig }
    const { timeout, signal: userSignal, ...fetchOptions } = options

    // Each attempt gets its own timeout from `options.timeout`, none when it is unset.
    const send = withTimeout(resolveFetch(customFetch))
    let lastError: Error | undefined

    for (let attempt = 0; attempt <= config.retries; attempt++) {
        try {
            // The timeout covers reading the body too.
            const fetchResponse = await send(url, { ...fetchOptions, signal: userSignal, timeout })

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
        } catch (error) {
            lastError = error as Error

            // Check if this error should trigger a retry
            const shouldRetry = attempt < config.retries && config.retryCondition(lastError)

            if (!shouldRetry) {
                // Add network error flag for network errors
                if (isNetworkError(lastError)) {
                    const networkError = lastError
                    networkError.isNetworkError = true
                }

                throw lastError
            }

            // Wait before retrying
            const delay = config.retryDelay(attempt + 1)
            if (delay > 0) {
                await new Promise((resolve) => setTimeout(resolve, delay))
            }
        }
    }

    // This should never be reached, but just in case
    throw lastError || new Error('Request failed after retries')
}
