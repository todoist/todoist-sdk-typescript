import { TodoistApi, createCommand } from '.'
import { ENDPOINT_SYNC } from '../consts/endpoints'
import { getLastRequest, mockApiResponse } from '../test-utils/msw-setup'
import {
    DEFAULT_AUTH_TOKEN,
    DEFAULT_FOLDER,
    DEFAULT_LABEL,
    DEFAULT_PROJECT,
} from '../test-utils/test-defaults'

const BASE_URL = 'https://custom.todoist.com'
const API_V1_11 = `${BASE_URL}/api/v1.11/`

const { order: _order, ...LABEL_FIELDS } = DEFAULT_LABEL
const RAW_LABEL = { ...LABEL_FIELDS, order_key: 'a1V' }
const LABEL = { ...LABEL_FIELDS, orderKey: 'a1V' }

const { defaultOrder: _defaultOrder, childOrder: _childOrder, ...FOLDER_FIELDS } = DEFAULT_FOLDER
const RAW_FOLDER = { ...FOLDER_FIELDS, default_order_key: 'a1V' }
const FOLDER = { ...FOLDER_FIELDS, defaultOrderKey: 'a1V' }

const FILTER_FIELDS = {
    id: '1',
    name: 'Work',
    query: '#Work',
    color: 'charcoal',
    isDeleted: false,
    isFavorite: false,
    isFrozen: false,
}
const RAW_FILTER = { ...FILTER_FIELDS, order_key: 'a1V' }
const FILTER = { ...FILTER_FIELDS, orderKey: 'a1V' }

const WORKSPACE_FILTER_FIELDS = {
    ...FILTER_FIELDS,
    workspaceId: '2',
    creatorUid: '3',
    updaterUid: '3',
    createdAt: new Date('2026-12-09T00:00:00Z'),
    updatedAt: new Date('2026-12-09T00:00:00Z'),
}
const RAW_WORKSPACE_FILTER = { ...WORKSPACE_FILTER_FIELDS, order_key: 'a1V' }
const WORKSPACE_FILTER = { ...WORKSPACE_FILTER_FIELDS, orderKey: 'a1V' }

function getTarget() {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl: BASE_URL })
}

describe('experimental TodoistApi sync endpoint', () => {
    describe('sync', () => {
        test('requests API v1.11 and returns labels with order keys', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: {
                    sync_token: 'abc',
                    labels: [{ ...RAW_LABEL, is_deleted: false }],
                    projects: [DEFAULT_PROJECT],
                },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({
                resourceTypes: ['labels', 'projects'],
                syncToken: '*',
            })

            expect(response.syncToken).toBe('abc')
            expect(response.labels).toEqual([{ ...LABEL, isDeleted: false }])
            expect(response.projects).toEqual([DEFAULT_PROJECT])
        })

        test('accepts a deleted label, which has no order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: { labels: [{ ...RAW_LABEL, order_key: null, is_deleted: true }] },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({ resourceTypes: ['labels'] })

            expect(response.labels).toEqual([{ ...LABEL, orderKey: null, isDeleted: true }])
        })

        test('rejects a label without an order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: { labels: [{ ...LABEL_FIELDS, item_order: 1 }] },
                options: { method: 'POST' },
            })

            await expect(getTarget().sync({ resourceTypes: ['labels'] })).rejects.toThrow(
                'orderKey',
            )
        })

        test('returns folders with order keys or null', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: { folders: [RAW_FOLDER, { ...RAW_FOLDER, default_order_key: null }] },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({ resourceTypes: ['folders'] })

            expect(response.folders).toEqual([FOLDER, { ...FOLDER, defaultOrderKey: null }])
        })

        test('returns personal and workspace filters with order keys or null', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: {
                    filters: [RAW_FILTER, { ...RAW_FILTER, order_key: null, isDeleted: true }],
                    workspace_filters: [
                        RAW_WORKSPACE_FILTER,
                        { ...RAW_WORKSPACE_FILTER, order_key: null, isDeleted: true },
                    ],
                },
                options: { method: 'POST' },
            })

            const response = await getTarget().sync({
                resourceTypes: ['filters', 'workspace_filters'],
            })

            expect(response.filters).toEqual([
                FILTER,
                { ...FILTER, orderKey: null, isDeleted: true },
            ])
            expect(response.workspaceFilters).toEqual([
                WORKSPACE_FILTER,
                { ...WORKSPACE_FILTER, orderKey: null, isDeleted: true },
            ])
        })

        test.each([
            { key: 'filters', raw: RAW_FILTER },
            { key: 'workspace_filters', raw: RAW_WORKSPACE_FILTER },
        ] as const)('rejects $key without an order key', async ({ key, raw }) => {
            const { order_key: _orderKey, ...fields } = raw
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: { [key]: [{ ...fields, item_order: 1 }] },
                options: { method: 'POST' },
            })

            await expect(getTarget().sync({ resourceTypes: [key] })).rejects.toThrow('orderKey')
        })

        test('sends the order key in label_add and label_update', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: {},
                options: { method: 'POST' },
            })

            await getTarget().sync({
                commands: [
                    createCommand('label_add', { name: 'Work', orderKey: 'a0' }),
                    createCommand('label_update', { id: '123', orderKey: 'a1V' }),
                ],
            })

            expect(getLastRequest()?.body).toMatchObject({
                commands: [
                    { type: 'label_add', args: { name: 'Work', order_key: 'a0' } },
                    { type: 'label_update', args: { id: '123', order_key: 'a1V' } },
                ],
            })
        })
    })

    describe('setViewOptions', () => {
        test('requests Sync on API v1.11', async () => {
            mockApiResponse({
                endpoint: `${API_V1_11}${ENDPOINT_SYNC}`,
                data: {},
                options: { method: 'POST' },
            })

            await getTarget().setViewOptions({ viewType: 'PROJECT', objectId: '123' })

            expect(getLastRequest()?.url).toBe(`${API_V1_11}${ENDPOINT_SYNC}`)
        })
    })
})
