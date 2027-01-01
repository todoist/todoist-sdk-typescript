import { vi } from 'vitest'
import { captureRequest, getLastRequest, HttpResponse, http, server } from '../test-utils/msw-setup'
import { TodoistRequestError } from '../types/errors'
import {
    isNetworkError,
    type CustomFetch,
    type HttpResponse as TodoistHttpResponse,
} from '../types/http'
import { isSuccess, request } from './http-client'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const DEFAULT_BASE_URI = 'https://someapi.com/'
const DEFAULT_ENDPOINT = 'endpoint'
const DEFAULT_AUTH_TOKEN = 'AToken'

const DEFAULT_PAYLOAD = {
    someKey: 'someValue',
}

const DEFAULT_RESPONSE_DATA = DEFAULT_PAYLOAD

describe('httpClient', () => {
    test('request makes GET request with correct URL and headers', async () => {
        const url = `${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`

        server.use(
            http.get(url, async ({ request }) => {
                const headers: Record<string, string> = {}
                request.headers.forEach((value, key) => {
                    headers[key] = value
                })

                await captureRequest(request)

                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        const result = await request({
            httpMethod: 'GET',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
        })

        const capturedRequest = getLastRequest()
        expect(capturedRequest).toBeDefined()
        expect(capturedRequest?.url).toBe(url)
        expect(capturedRequest?.method).toBe('GET')
        // A request without a body has no content type.
        expect(capturedRequest?.headers['content-type']).toBeUndefined()

        expect(result.data).toEqual(DEFAULT_RESPONSE_DATA)
        expect(result.status).toBe(200)
    })

    test('request adds authorization header if token is passed', async () => {
        const url = `${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`

        server.use(
            http.get(url, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        await request({
            httpMethod: 'GET',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
        })

        const capturedRequest = getLastRequest()
        expect(capturedRequest).toBeDefined()
        expect(capturedRequest?.headers['authorization']).toBe(`Bearer ${DEFAULT_AUTH_TOKEN}`)
    })

    test('request sends custom headers without letting them replace auth or request id', async () => {
        const url = `${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`

        server.use(
            http.post(url, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        await request({
            httpMethod: 'POST',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
            customHeaders: {
                'Doist-Platform': 'cli',
                authorization: 'Bearer forged',
                'x-request-id': 'forged',
            },
        })

        const capturedRequest = getLastRequest()
        // A POST without a body has no content type.
        expect(capturedRequest?.headers['content-type']).toBeUndefined()
        expect(capturedRequest?.headers['doist-platform']).toBe('cli')
        expect(capturedRequest?.headers['authorization']).toBe(`Bearer ${DEFAULT_AUTH_TOKEN}`)
        expect(capturedRequest?.headers['x-request-id']).toMatch(UUID_V4)
    })

    test.each(['https://api.todoist.com/api/v1/', 'https://api.todoist.com/api/v1.6/'])(
        'POST to %s sends no automatic request id',
        async (baseUri) => {
            server.use(
                http.post(`${baseUri}${DEFAULT_ENDPOINT}`, async ({ request }) => {
                    await captureRequest(request)
                    return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
                }),
            )

            await request({
                httpMethod: 'POST',
                baseUri,
                relativePath: DEFAULT_ENDPOINT,
                apiToken: DEFAULT_AUTH_TOKEN,
            })

            expect(getLastRequest()?.headers['x-request-id']).toBeUndefined()
        },
    )

    test('a GET sends its query with arrays as JSON, a Date as its ISO string, and no nulls', async () => {
        const url = `${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`
        server.use(
            http.get(url, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        await request({
            httpMethod: 'GET',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            payload: {
                filter: 'today',
                ids: ['a', null, 'b'],
                since: new Date('2026-01-02T03:04:05.000Z'),
                nullValue: null,
                undefinedValue: undefined,
            },
        })

        const query = new URL(getLastRequest()?.url ?? '').searchParams
        expect([...query.keys()]).toEqual(['filter', 'ids', 'since'])
        expect(query.get('filter')).toBe('today')
        expect(query.get('ids')).toBe('["a","b"]')
        expect(query.get('since')).toBe('2026-01-02T03:04:05.000Z')
    })

    test('a POST keeps the request id the caller passes, on /api/v1/ too', async () => {
        const baseUri = 'https://api.todoist.com/api/v1/'
        server.use(
            http.post(`${baseUri}${DEFAULT_ENDPOINT}`, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        await request({
            httpMethod: 'POST',
            baseUri,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
            requestId: 'caller-id',
        })

        expect(getLastRequest()?.headers['x-request-id']).toBe('caller-id')
    })

    test('GET request converts camelCase parameters to snake_case in URL', async () => {
        server.use(
            http.get(`${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        await request({
            httpMethod: 'GET',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
            payload: {
                projectId: '123',
                isCompleted: true,
                parentItemId: '456',
                dueDatetime: '2024-01-01T12:00:00Z',
            },
        })

        const capturedRequest = getLastRequest()
        expect(capturedRequest).toBeDefined()
        expect(capturedRequest?.url).toContain('project_id=123')
        expect(capturedRequest?.url).toContain('is_completed=true')
        expect(capturedRequest?.url).toContain('parent_item_id=456')
        expect(capturedRequest?.url).toContain('due_datetime=2024-01-01T12%3A00%3A00Z')
        expect(capturedRequest?.headers['authorization']).toBe(`Bearer ${DEFAULT_AUTH_TOKEN}`)
    })

    test('POST request with JSON payload', async () => {
        server.use(
            http.post(`${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`, async ({ request }) => {
                await captureRequest(request)
                return HttpResponse.json(DEFAULT_RESPONSE_DATA, { status: 200 })
            }),
        )

        const result = await request({
            httpMethod: 'POST',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
            payload: DEFAULT_PAYLOAD,
        })

        const capturedRequest = getLastRequest()
        expect(capturedRequest).toBeDefined()
        expect(capturedRequest?.method).toBe('POST')
        expect(capturedRequest?.headers['authorization']).toBe(`Bearer ${DEFAULT_AUTH_TOKEN}`)
        expect(capturedRequest?.headers['content-type']).toBe('application/json')
        expect(capturedRequest?.body).toEqual({ some_key: 'someValue' })

        expect(result.data).toEqual(DEFAULT_RESPONSE_DATA)
    })

    test('Error handling returns TodoistRequestError', async () => {
        const statusCode = 403
        const responseData = 'Forbidden'

        server.use(
            http.get(`${DEFAULT_BASE_URI}${DEFAULT_ENDPOINT}`, () => {
                return HttpResponse.json(responseData, {
                    status: statusCode,
                    headers: { 'X-Request-Id': 'request-403' },
                })
            }),
        )

        const error = await request({
            httpMethod: 'GET',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            apiToken: DEFAULT_AUTH_TOKEN,
        }).catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(TodoistRequestError)
        expect(error).toMatchObject({
            message: 'Request failed with status 403',
            httpStatusCode: statusCode,
            responseData,
            requestId: 'request-403',
        })
    })

    test('a request that gets no response rejects with a TodoistRequestError that isNetworkError recognises', async () => {
        const customFetch = vi.fn<CustomFetch>().mockRejectedValue(new TypeError('fetch failed'))

        vi.useFakeTimers()
        const pending = request({
            httpMethod: 'DELETE',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            customFetch,
        }).catch((caught: unknown) => caught)
        // Skip the waits between attempts.
        await vi.runAllTimersAsync()
        const error = await pending
        vi.useRealTimers()

        // A DELETE isn't a write, so it is retried: four attempts in all.
        expect(customFetch).toHaveBeenCalledTimes(4)
        expect(error).toBeInstanceOf(TodoistRequestError)
        expect(error).toMatchObject({
            message: 'fetch failed after 4 attempts',
            httpStatusCode: undefined,
        })
        expect(isNetworkError(error as Error)).toBe(true)
    })

    test('gives each attempt 30 seconds, even through a customFetch that ignores its signal', async () => {
        // Never settles, and never looks at the signal it's given.
        const customFetch = vi.fn<CustomFetch>(() => new Promise(() => {}))

        vi.useFakeTimers()
        let settled = false
        const pending = request({
            httpMethod: 'POST',
            baseUri: 'https://api.todoist.com/api/v1/',
            relativePath: DEFAULT_ENDPOINT,
            customFetch,
        })
            .catch((caught: unknown) => caught)
            .finally(() => {
                settled = true
            })
        await vi.advanceTimersByTimeAsync(29_999)
        const settledEarly = settled
        await vi.advanceTimersByTimeAsync(1)
        const error = await pending
        vi.useRealTimers()

        expect(settledEarly).toBe(false)
        // A POST without a request id isn't retried.
        expect(customFetch).toHaveBeenCalledTimes(1)
        expect(error).toBeInstanceOf(TodoistRequestError)
        expect(isNetworkError(error as Error)).toBe(true)
    })

    test('retries a POST that carries a request id, with the same id each time', async () => {
        const customFetch = vi
            .fn<CustomFetch>()
            .mockRejectedValueOnce(new TypeError('fetch failed'))
            .mockResolvedValue({
                ok: true,
                status: 200,
                statusText: 'OK',
                headers: {},
                text: () => Promise.resolve('{}'),
                json: () => Promise.resolve({}),
            })

        vi.useFakeTimers()
        const pending = request({
            httpMethod: 'POST',
            baseUri: DEFAULT_BASE_URI,
            relativePath: DEFAULT_ENDPOINT,
            customFetch,
        }).catch((caught: unknown) => caught)
        await vi.runAllTimersAsync()
        const result = await pending
        vi.useRealTimers()

        expect(result).toMatchObject({ status: 200, data: {} })
        expect(customFetch).toHaveBeenCalledTimes(2)
        const [first, second] = customFetch.mock.calls.map(
            ([, init]) => (init?.headers as Record<string, string> | undefined)?.['X-Request-Id'],
        )
        expect(first).toMatch(UUID_V4)
        expect(second).toBe(first)
    })

    const responseStatusTheories = [
        [100, false],
        [200, true],
        [299, true],
        [300, false],
    ] as const

    test.each(responseStatusTheories)('status code %p returns isSuccess %p', (status, expected) => {
        const response: TodoistHttpResponse = {
            status,
            statusText: 'Test',
            headers: {},
            data: null,
        }
        const success = isSuccess(response)
        expect(success).toEqual(expected)
    })
})
