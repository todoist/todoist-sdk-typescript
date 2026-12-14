import { TodoistApi, type ActivityEvent, type ActivityObjectEventType } from '.'
import { getActivitiesBaseUri, ENDPOINT_REST_ACTIVITIES } from './consts/endpoints'
import { server, http, HttpResponse } from './test-utils/msw-setup'
import { DEFAULT_AUTH_TOKEN } from './test-utils/test-defaults'
import { TodoistArgumentError } from './types'

function getTarget(baseUrl = 'https://api.todoist.com') {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl })
}

const DEFAULT_ACTIVITY_RESPONSE: ActivityEvent[] = [
    {
        id: '1',
        objectType: 'item',
        objectId: '123456',
        eventType: 'added',
        eventDate: new Date('2025-01-10T10:00:00Z'),
        parentProjectId: '789',
        parentItemId: null,
        initiatorId: 'user123',
        extraData: {
            content: 'Test task',
            client: 'web',
        },
    },
    {
        id: '2',
        objectType: 'project',
        objectId: '789',
        eventType: 'updated',
        eventDate: new Date('2025-01-10T11:00:00Z'),
        parentProjectId: null,
        parentItemId: null,
        initiatorId: 'user123',
        extraData: {
            name: 'Updated Project',
            last_name: 'Old Project',
        },
    },
]

const ACTIVITY_WITH_UNKNOWN_FIELDS: ActivityEvent[] = [
    {
        id: '3',
        objectType: 'future_type',
        objectId: '999',
        eventType: 'new_event_type',
        eventDate: new Date('2025-01-10T12:00:00Z'),
        parentProjectId: null,
        parentItemId: null,
        initiatorId: null,
        extraData: {
            future_field: 'some value',
            another_unknown: 123,
        },
        unknownField1: 'should not crash',
        unknownField2: { nested: 'object' },
    } as ActivityEvent,
]

describe('TodoistApi activity endpoints', () => {
    describe('getActivityLogs', () => {
        test('returns activity events from response', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: DEFAULT_ACTIVITY_RESPONSE,
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs()

            expect(result.results).toHaveLength(2)
            expect(result.results[0].objectType).toBe('task') // Converted from 'item' to 'task'
            expect(result.results[0].eventType).toBe('added')
            expect(result.nextCursor).toBeNull()
        })

        test('requests API v1.12 with objectId and its type, and keeps a 37-digit ID exact', async () => {
            const activityId = '1234567890123456789012345678901234567'
            let requestedUrl: URL | undefined
            server.use(
                http.get('https://api.todoist.com/api/v1.12/activities', ({ request }) => {
                    requestedUrl = new URL(request.url)
                    return HttpResponse.json({
                        results: [{ ...DEFAULT_ACTIVITY_RESPONSE[0], id: activityId }],
                        nextCursor: null,
                    })
                }),
            )

            // v1.12 rejects objectId unless its type is the only one in objectEventTypes.
            const result = await getTarget().getActivityLogs({
                objectId: '123456',
                objectEventTypes: 'task:',
            })

            expect(requestedUrl?.searchParams.get('object_id')).toBe('123456')
            expect(requestedUrl?.searchParams.get('object_event_types')).toBe('["item:"]')
            expect(result.results[0].id).toBe(activityId)
        })

        test('keeps a custom base URL host when requesting API v1.12', async () => {
            let requestedUrl: URL | undefined
            server.use(
                http.get('https://staging.example.com/api/v1.12/activities', ({ request }) => {
                    requestedUrl = new URL(request.url)
                    return HttpResponse.json({ results: [], nextCursor: null })
                }),
            )

            await getTarget('https://staging.example.com').getActivityLogs()

            expect(requestedUrl?.origin).toBe('https://staging.example.com')
            expect(requestedUrl?.pathname).toBe('/api/v1.12/activities')
        })

        test('handles pagination with cursor and limit', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: DEFAULT_ACTIVITY_RESPONSE,
                            nextCursor: 'next_cursor_token',
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs({
                cursor: 'prev_cursor',
                limit: 10,
            })

            expect(result.nextCursor).toBe('next_cursor_token')
        })

        test('handles unknown event types and fields without crashing', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: ACTIVITY_WITH_UNKNOWN_FIELDS,
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs()

            expect(result.results).toHaveLength(1)
            expect(result.results[0].objectType).toBe('future_type')
            expect(result.results[0].eventType).toBe('new_event_type')
            expect(result.results[0].extraData).toEqual({
                futureField: 'some value',
                anotherUnknown: 123,
            })
        })

        test.each([
            {
                description: 'Date objects',
                args: {
                    dateFrom: new Date('2025-01-15T10:30:00Z'),
                    dateTo: new Date('2025-01-20T15:45:00Z'),
                },
            },
            {
                description: 'string values',
                args: { dateFrom: '2025-01-15', dateTo: '2025-01-20' },
            },
        ])(
            'sends date_from and date_to query params when dateFrom/dateTo $description provided',
            async ({ args }) => {
                let capturedUrl: URL | null = null
                server.use(
                    http.get(
                        `${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`,
                        ({ request }) => {
                            capturedUrl = new URL(request.url)
                            return HttpResponse.json(
                                { results: DEFAULT_ACTIVITY_RESPONSE, nextCursor: null },
                                { status: 200 },
                            )
                        },
                    ),
                )

                await getTarget().getActivityLogs(args)

                expect(capturedUrl).not.toBeNull()
                expect(capturedUrl!.searchParams.get('date_from')).toBe('2025-01-15')
                expect(capturedUrl!.searchParams.get('date_to')).toBe('2025-01-20')
            },
        )

        test('no date params results in no date_from or date_to in URL', async () => {
            let capturedUrl: URL | null = null
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, ({ request }) => {
                    capturedUrl = new URL(request.url)
                    return HttpResponse.json(
                        {
                            results: DEFAULT_ACTIVITY_RESPONSE,
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            await api.getActivityLogs()

            expect(capturedUrl).not.toBeNull()
            expect(capturedUrl!.searchParams.has('date_from')).toBe(false)
            expect(capturedUrl!.searchParams.has('date_to')).toBe(false)
        })

        test('converts Date objects with correct timezone handling (dateFrom)', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: DEFAULT_ACTIVITY_RESPONSE,
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const dateFrom = new Date(2025, 0, 15, 23, 59, 59)

            const result = await api.getActivityLogs({
                dateFrom,
            })

            expect(result.results).toHaveLength(2)
        })

        test('converts legacy "item" to modern "task" in response', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: [
                                {
                                    id: '1',
                                    objectType: 'item',
                                    objectId: '123',
                                    eventType: 'added',
                                    eventDate: '2025-01-10T10:00:00Z',
                                    parentProjectId: null,
                                    parentItemId: null,
                                    initiatorId: 'user123',
                                    extraData: {},
                                },
                            ],
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs()

            expect(result.results[0].objectType).toBe('task')
        })

        test('converts legacy "note" to modern "comment" in response', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: [
                                {
                                    id: '1',
                                    objectType: 'note',
                                    objectId: '456',
                                    eventType: 'added',
                                    eventDate: '2025-01-10T10:00:00Z',
                                    parentProjectId: null,
                                    parentItemId: null,
                                    initiatorId: 'user123',
                                    extraData: {},
                                },
                            ],
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs()

            expect(result.results[0].objectType).toBe('comment')
        })

        test('leaves project objectType unchanged in response', async () => {
            server.use(
                http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                    return HttpResponse.json(
                        {
                            results: [
                                {
                                    id: '1',
                                    objectType: 'project',
                                    objectId: '789',
                                    eventType: 'updated',
                                    eventDate: '2025-01-10T10:00:00Z',
                                    parentProjectId: null,
                                    parentItemId: null,
                                    initiatorId: 'user123',
                                    extraData: {},
                                },
                            ],
                            nextCursor: null,
                        },
                        { status: 200 },
                    )
                }),
            )

            const api = getTarget()
            const result = await api.getActivityLogs()

            expect(result.results[0].objectType).toBe('project')
        })

        describe('objectEventTypes parameter', () => {
            function setupActivityHandler(onRequest?: (url: URL) => void) {
                server.use(
                    http.get(
                        `${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`,
                        ({ request }) => {
                            if (onRequest) onRequest(new URL(request.url))
                            return HttpResponse.json(
                                { results: DEFAULT_ACTIVITY_RESPONSE, nextCursor: null },
                                { status: 200 },
                            )
                        },
                    ),
                )
            }

            function getObjectEventTypes(url: URL): string[] | null {
                const raw = url.searchParams.get('object_event_types')
                return raw ? (JSON.parse(raw) as string[]) : null
            }

            test.each([
                {
                    description: 'single modern task value normalized to item',
                    args: { objectEventTypes: 'task:added' as const },
                    expectedValues: ['item:added'],
                    absentParams: ['object_type', 'event_type'],
                },
                {
                    description: 'comment type normalized to note',
                    args: { objectEventTypes: 'comment:added' as const },
                    expectedValues: ['note:added'],
                    absentParams: [],
                },
                {
                    description: 'partial filter with object only normalized',
                    args: { objectEventTypes: 'task:' as const },
                    expectedValues: ['item:'],
                    absentParams: [],
                },
                {
                    description: 'partial filter with event only passes through unchanged',
                    args: { objectEventTypes: ':deleted' as const },
                    expectedValues: [':deleted'],
                    absentParams: [],
                },
                {
                    description: 'object and event types the SDK does not list pass through',
                    args: { objectEventTypes: 'section:reordered' },
                    expectedValues: ['section:reordered'],
                    absentParams: [],
                },
                {
                    description: 'array of values sent as JSON-encoded array',
                    args: {
                        objectEventTypes: [
                            'task:added',
                            'project:deleted',
                        ] as ActivityObjectEventType[],
                    },
                    expectedValues: ['item:added', 'project:deleted'],
                    absentParams: [],
                },
            ])('objectEventTypes: $description', async ({ args, expectedValues, absentParams }) => {
                let capturedUrl: URL | null = null
                setupActivityHandler((url) => {
                    capturedUrl = url
                })

                await getTarget().getActivityLogs(args)

                expect(capturedUrl).not.toBeNull()
                expect(getObjectEventTypes(capturedUrl!)).toEqual(expectedValues)
                for (const param of absentParams) {
                    expect(capturedUrl!.searchParams.has(param)).toBe(false)
                }
            })

            test('no filter params results in no object_event_types in URL', async () => {
                let capturedUrl: URL | null = null
                setupActivityHandler((url) => {
                    capturedUrl = url
                })

                await getTarget().getActivityLogs()

                expect(capturedUrl).not.toBeNull()
                expect(capturedUrl!.searchParams.has('object_event_types')).toBe(false)
            })
        })

        describe('objectId', () => {
            test.each([
                { description: 'no objectEventTypes', objectEventTypes: undefined },
                { description: 'an event type alone', objectEventTypes: ':deleted' as const },
                {
                    description: 'two object types',
                    objectEventTypes: ['task:', 'project:'] as ActivityObjectEventType[],
                },
                { description: 'an empty list', objectEventTypes: [] as ActivityObjectEventType[] },
                {
                    description: 'a negated object type',
                    objectEventTypes: '!task:' as ActivityObjectEventType,
                },
            ])('rejects $description without sending a request', async ({ objectEventTypes }) => {
                let requested = false
                server.use(
                    http.get(`${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`, () => {
                        requested = true
                        return HttpResponse.json({ results: [], nextCursor: null })
                    }),
                )

                const call = getTarget().getActivityLogs({ objectId: '123456', objectEventTypes })

                await expect(call).rejects.toThrow(TodoistArgumentError)
                await expect(call).rejects.toThrow(
                    "getActivityLogs needs the object's type with `objectId`: pass it as the only object type in `objectEventTypes`, such as `'task:'` or `['task:added', 'task:updated']`.",
                )
                expect(requested).toBe(false)
            })

            test('sends objectId when every entry names the same object type, by either name', async () => {
                let capturedUrl: URL | undefined
                server.use(
                    http.get(
                        `${getActivitiesBaseUri()}${ENDPOINT_REST_ACTIVITIES}`,
                        ({ request }) => {
                            capturedUrl = new URL(request.url)
                            return HttpResponse.json({ results: [], nextCursor: null })
                        },
                    ),
                )

                await getTarget().getActivityLogs({
                    objectId: '123456',
                    objectEventTypes: ['task:added', 'item:completed'] as ActivityObjectEventType[],
                })

                expect(capturedUrl?.searchParams.get('object_id')).toBe('123456')
                expect(capturedUrl?.searchParams.get('object_event_types')).toBe(
                    '["item:added","item:completed"]',
                )
            })
        })
    })
})
