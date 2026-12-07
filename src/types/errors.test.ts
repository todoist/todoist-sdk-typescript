import { ApiRequestError, ArgumentError } from '@todoist/sdk-core'
import { TodoistArgumentError, TodoistRequestError, TodoistSyncError } from './errors'

describe('errors', () => {
    const isAuthenticationErrorTheories = [
        [undefined, false],
        [200, false],
        [401, true],
        [403, true],
        [500, false],
    ] as const

    test.each(isAuthenticationErrorTheories)(
        'TodoistRequestError for status code %p reports isAuthenticationError = %p',
        (statusCode, isAuthenticationError) => {
            const requestError = new TodoistRequestError('An Error', statusCode, undefined)
            expect(requestError.isAuthenticationError()).toEqual(isAuthenticationError)
        },
    )

    test('TodoistRequestError takes its status, body and headers in an init object', () => {
        const headers = new Headers({ 'X-Request-Id': 'request-1', 'Retry-After': '2' })
        const cause = new Error('underlying')
        const requestError = new TodoistRequestError('An Error', {
            httpStatusCode: 429,
            responseData: { error: 'Too many requests' },
            headers,
            cause,
        })

        expect(requestError).toBeInstanceOf(ApiRequestError)
        expect(requestError).toMatchObject({
            name: 'TodoistRequestError',
            message: 'An Error',
            httpStatusCode: 429,
            responseData: { error: 'Too many requests' },
            headers,
            requestId: 'request-1',
            retryAfterMs: 2000,
            cause,
        })
        expect(requestError.isRateLimitError()).toBe(true)
    })

    test('TodoistRequestError still takes its status and body as arguments', () => {
        const requestError = new TodoistRequestError('An Error', 404, { error: 'Not found' })

        expect(requestError).toMatchObject({
            name: 'TodoistRequestError',
            httpStatusCode: 404,
            responseData: { error: 'Not found' },
        })
    })

    test('TodoistSyncError reports the first failed command', () => {
        const syncError = new TodoistSyncError(
            {
                error: 'Item not found',
                errorCode: 22,
                errorExtra: { id: '1' },
                httpCode: 404,
                errorTag: 'ITEM_NOT_FOUND',
            },
            { syncStatus: {}, tempIdMapping: {} },
        )

        expect(syncError).toBeInstanceOf(TodoistRequestError)
        expect(syncError).toMatchObject({
            name: 'TodoistSyncError',
            message: 'Item not found',
            httpStatusCode: 404,
            responseData: { id: '1' },
        })
    })

    test('TodoistArgumentError is an sdk-core ArgumentError', () => {
        expect(new TodoistArgumentError('An Error')).toBeInstanceOf(ArgumentError)
    })

    test('TodoistArgumentError preserves its class name', () => {
        expect(new TodoistArgumentError('An Error')).toHaveProperty('name', 'TodoistArgumentError')
    })
})
