import { TodoistApi } from '.'
import { ENDPOINT_REST_LABELS, ENDPOINT_REST_LABELS_SEARCH } from '../consts/endpoints'
import { getLastRequest, mockApiResponse } from '../test-utils/msw-setup'
import { DEFAULT_AUTH_TOKEN, DEFAULT_LABEL } from '../test-utils/test-defaults'

const API_V1_8 = 'https://api.todoist.com/api/v1.8/'

const { order: _order, ...LABEL_FIELDS } = DEFAULT_LABEL
const RAW_LABEL = { ...LABEL_FIELDS, order_key: 'a1V' }
const LABEL = { ...LABEL_FIELDS, orderKey: 'a1V' }

function getTarget(baseUrl = 'https://api.todoist.com') {
    return new TodoistApi(DEFAULT_AUTH_TOKEN, { baseUrl })
}

describe('experimental TodoistApi label endpoints', () => {
    describe('getLabel', () => {
        test('requests API v1.8 and returns the label with its order key', async () => {
            mockApiResponse({ endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`, data: RAW_LABEL })

            const label = await getTarget().getLabel('123')

            expect(label).toEqual(LABEL)
        })

        test('rejects a label without an order key', async () => {
            const { order_key: _orderKey, ...labelWithoutKey } = RAW_LABEL
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`,
                data: { ...labelWithoutKey, order: 1 },
            })

            await expect(getTarget().getLabel('123')).rejects.toThrow('orderKey')
        })
    })

    describe('getLabels', () => {
        test('requests API v1.8 and returns labels with order keys', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}`,
                data: { results: [RAW_LABEL], next_cursor: null },
            })

            const { results } = await getTarget().getLabels()

            expect(results).toEqual([LABEL])
        })
    })

    describe('searchLabels', () => {
        test('requests API v1.8 and returns labels with order keys', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS_SEARCH}`,
                data: { results: [RAW_LABEL], next_cursor: null },
            })

            const { results } = await getTarget().searchLabels({ query: 'Work' })

            expect(results).toEqual([LABEL])
        })
    })

    describe('addLabel', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}`,
                data: RAW_LABEL,
                options: { method: 'POST' },
            })

            const label = await getTarget().addLabel({ name: 'Work', orderKey: 'a1V' })

            expect(getLastRequest()?.body).toEqual({ name: 'Work', order_key: 'a1V' })
            expect(label).toEqual(LABEL)
        })
    })

    describe('updateLabel', () => {
        test('sends the order key', async () => {
            mockApiResponse({
                endpoint: `${API_V1_8}${ENDPOINT_REST_LABELS}/123`,
                data: RAW_LABEL,
                options: { method: 'POST' },
            })

            await getTarget().updateLabel('123', { orderKey: 'a1V' })

            expect(getLastRequest()?.body).toEqual({ order_key: 'a1V' })
        })
    })
})
