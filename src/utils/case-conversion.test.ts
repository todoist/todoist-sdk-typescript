import { describe, expect, test } from 'vitest'
import { camelCaseKeys, snakeCaseKeys } from './case-conversion'

describe('camelCaseKeys', () => {
    test('converts snake_case keys at any depth', () => {
        expect(camelCaseKeys({ parent_id: '1', due: { is_recurring: false } })).toEqual({
            parentId: '1',
            due: { isRecurring: false },
        })
    })

    test('keeps a key with a non-ASCII character as it is', () => {
        expect(camelCaseKeys({ reactions: { '👍': ['1'], café_au_lait: ['2'] } })).toEqual({
            reactions: { '👍': ['1'], café_au_lait: ['2'] },
        })
    })

    test('keeps a leading underscore', () => {
        expect(camelCaseKeys({ _private_field: 1 })).toEqual({ _privateField: 1 })
    })

    test('leaves the value of a verbatim field unconverted', () => {
        expect(
            camelCaseKeys({ property_settings: { 'field:6Jf8VQXx': { is_hidden: true } } }),
        ).toEqual({
            propertySettings: { 'field:6Jf8VQXx': { is_hidden: true } },
        })
    })

    test("keeps an identifier map's keys and converts its values", () => {
        expect(
            camelCaseKeys(
                { sync_status: { 'a3bb189e-8bf9': { error_code: 15 } } },
                { opaqueKeyMaps: new Set(['sync_status']) },
            ),
        ).toEqual({ syncStatus: { 'a3bb189e-8bf9': { errorCode: 15 } } })
    })
})

describe('snakeCaseKeys', () => {
    test('converts camelCase keys at any depth', () => {
        expect(snakeCaseKeys({ projectId: '1', due: { isRecurring: false } })).toEqual({
            project_id: '1',
            due: { is_recurring: false },
        })
    })

    test('adds no leading underscore to a key starting with a capital', () => {
        expect(snakeCaseKeys({ FooBar: 1 })).toEqual({ foo_bar: 1 })
    })

    test('leaves the value of a verbatim field unconverted', () => {
        expect(snakeCaseKeys({ idOrderMapping: { '6Jf8VQXx': 1 } })).toEqual({
            id_order_mapping: { '6Jf8VQXx': 1 },
        })
    })
})
