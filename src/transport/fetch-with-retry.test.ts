import { NetworkError } from '@todoist/sdk-core'
import { routeDefaultFetchToGlobal } from '@todoist/sdk-core/testing'
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest'
import type { CustomFetch, CustomFetchResponse } from '../types/http'
import { fetchWithRetry } from './fetch-with-retry'

// Route sdk-core's default fetch to the global `fetch`, so that stubbing the
// global `fetch` stands in for the default transport.
const undoRouting = routeDefaultFetchToGlobal()
afterAll(undoRouting)

describe('fetchWithRetry', () => {
    const originalFetch = global.fetch

    afterEach(() => {
        global.fetch = originalFetch
        vi.useRealTimers()
        vi.restoreAllMocks()
        vi.clearAllMocks()
    })

    test('uses the default fetch when customFetch is not provided', async () => {
        const fetchMock = vi.fn<typeof fetch>()
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ ok: true }), {
                status: 200,
                statusText: 'OK',
                headers: { 'content-type': 'application/json' },
            }),
        )
        global.fetch = fetchMock

        const response = await fetchWithRetry<{ ok: boolean }>({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: { method: 'GET' },
        })

        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.todoist.com/api/v1/tasks',
            expect.objectContaining({ method: 'GET' }),
        )
        expect(response.data).toEqual({ ok: true })
        expect(response.headers).toEqual({ 'content-type': 'application/json' })
    })

    test('prefers customFetch over the built-in fetch path', async () => {
        const fetchMock = vi.fn<typeof fetch>()
        global.fetch = fetchMock

        const customFetch = vi.fn<CustomFetch>()
        customFetch.mockResolvedValue(createResponse('{"ok":true}'))

        const response = await fetchWithRetry<{ ok: boolean }>({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: {
                method: 'POST',
                timeout: 1000,
                headers: { 'x-test': '1' },
            },
            customFetch,
        })

        expect(customFetch).toHaveBeenCalledTimes(1)
        expect(customFetch).toHaveBeenCalledWith(
            'https://api.todoist.com/api/v1/tasks',
            expect.objectContaining({
                method: 'POST',
                timeout: 1000,
                headers: { 'x-test': '1' },
            }),
        )
        expect(fetchMock).not.toHaveBeenCalled()
        expect(response.data).toEqual({ ok: true })
    })

    test('retries network errors using the configured retry policy', async () => {
        const customFetch = vi.fn<CustomFetch>()
        customFetch
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockResolvedValue(createResponse('{"retried":true}'))

        const response = await fetchWithRetry<{ retried: boolean }>({
            url: 'https://api.todoist.com/api/v1/tasks',
            retryConfig: {
                retries: 2,
                retryDelay: () => 0,
            },
            customFetch,
        })

        expect(customFetch).toHaveBeenCalledTimes(3)
        expect(response.data).toEqual({ retried: true })
    })

    test('retries timeout errors when configured', async () => {
        vi.useFakeTimers()

        const fetchMock = vi.fn<typeof fetch>()
        fetchMock
            .mockImplementationOnce(
                (_url: Parameters<typeof fetch>[0], options?: Parameters<typeof fetch>[1]) =>
                    new Promise<Response>((_resolve, reject) => {
                        options?.signal?.addEventListener(
                            'abort',
                            () => {
                                const reason = options.signal?.reason
                                reject(
                                    reason instanceof Error
                                        ? reason
                                        : new Error(String(reason ?? 'Request aborted')),
                                )
                            },
                            { once: true },
                        )
                    }),
            )
            .mockResolvedValueOnce(
                new Response(JSON.stringify({ ok: true }), {
                    status: 200,
                    statusText: 'OK',
                }),
            )
        global.fetch = fetchMock

        const requestPromise = fetchWithRetry<{ ok: boolean }>({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: { method: 'GET', timeout: 20 },
            retryConfig: {
                retries: 1,
                retryDelay: () => 0,
            },
        })

        // The first attempt times out at 20ms, and the retry's wait is a timer too.
        await vi.advanceTimersByTimeAsync(20)
        await vi.runOnlyPendingTimersAsync()

        const response = await requestPromise

        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(response.data).toEqual({ ok: true })
    })

    test('aborts default fetch requests when the timeout is reached', async () => {
        vi.useFakeTimers()

        const fetchMock = vi.fn<typeof fetch>()
        fetchMock.mockImplementation(
            (_url: Parameters<typeof fetch>[0], options?: Parameters<typeof fetch>[1]) =>
                new Promise<Response>((_resolve, reject) => {
                    options?.signal?.addEventListener(
                        'abort',
                        () => {
                            const reason = options.signal?.reason
                            reject(
                                reason instanceof Error
                                    ? reason
                                    : new Error(String(reason ?? 'Request aborted')),
                            )
                        },
                        { once: true },
                    )
                }),
        )
        global.fetch = fetchMock

        const requestPromise = fetchWithRetry({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: { method: 'GET', timeout: 20 },
            retryConfig: { retries: 0 },
        })
        const requestExpectation = expect(requestPromise).rejects.toThrow(
            'Request timed out after 20ms',
        )

        await vi.advanceTimersByTimeAsync(20)

        await requestExpectation

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.todoist.com/api/v1/tasks',
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        )
    })

    test('times out a customFetch that ignores its signal', async () => {
        vi.useFakeTimers()

        // Never settles, and never looks at the signal it's given.
        const customFetch = vi.fn<CustomFetch>(() => new Promise<CustomFetchResponse>(() => {}))

        const requestPromise = fetchWithRetry({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: { method: 'GET', timeout: 20 },
            retryConfig: { retries: 0 },
            customFetch,
        })
        const requestExpectation = expect(requestPromise).rejects.toThrow(
            'Request timed out after 20ms',
        )

        await vi.advanceTimersByTimeAsync(20)

        await requestExpectation
    })

    test('does not retry a write without a request id', async () => {
        const customFetch = vi.fn<CustomFetch>()
        customFetch.mockRejectedValue(new TypeError('fetch failed'))

        const error = await fetchWithRetry({
            url: 'https://api.todoist.com/api/v1/tasks',
            options: { method: 'POST', body: '{}' },
            retryConfig: { retryDelay: () => 0 },
            customFetch,
        }).catch((caught: unknown) => caught)

        expect(customFetch).toHaveBeenCalledTimes(1)
        expect(error).toBeInstanceOf(NetworkError)
        expect(error).toMatchObject({ attempts: 1 })
    })

    test('retries a write that carries a request id', async () => {
        const customFetch = vi.fn<CustomFetch>()
        customFetch
            .mockRejectedValueOnce(new TypeError('fetch failed'))
            .mockResolvedValue(createResponse('{"ok":true}'))

        const response = await fetchWithRetry<{ ok: boolean }>({
            url: 'https://api.todoist.com/sync/v9/sync',
            options: { method: 'POST', body: '{}', headers: { 'X-Request-Id': 'request-1' } },
            retryConfig: { retryDelay: () => 0 },
            customFetch,
        })

        expect(customFetch).toHaveBeenCalledTimes(2)
        expect(response.data).toEqual({ ok: true })
    })

    test('rejects with a NetworkError giving the attempts once every one fails', async () => {
        const customFetch = vi.fn<CustomFetch>()
        customFetch.mockRejectedValue(new TypeError('fetch failed'))

        const error = await fetchWithRetry({
            url: 'https://api.todoist.com/api/v1/tasks',
            retryConfig: { retries: 2, retryDelay: () => 0 },
            customFetch,
        }).catch((caught: unknown) => caught)

        expect(customFetch).toHaveBeenCalledTimes(3)
        expect(error).toBeInstanceOf(NetworkError)
        expect(error).toMatchObject({ message: 'fetch failed after 3 attempts', attempts: 3 })
    })

    test('returns raw text when the response body is not JSON', async () => {
        const customFetch = vi.fn<CustomFetch>()
        customFetch.mockResolvedValue(createResponse('plain text response'))

        const response = await fetchWithRetry<string>({
            url: 'https://api.todoist.com/api/v1/tasks',
            customFetch,
        })

        expect(response.data).toBe('plain text response')
    })
})

function createResponse(body: string): CustomFetchResponse {
    return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {},
        text: () => Promise.resolve(body),
        json: () => Promise.resolve(JSON.parse(body) as unknown),
    }
}
