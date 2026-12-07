import { compareOrderKeys, generateOrderKeyBetween, generateOrderKeysBetween } from '../index'
import { TodoistArgumentError } from '../types/errors'

describe('generateOrderKeyBetween', () => {
    test('returns a key that sorts between its neighbors', () => {
        expect(generateOrderKeyBetween('a1', 'a2')).toBe('a1V')
    })

    test.each([
        [null, 'a0', 'Zz'],
        ['a1', null, 'a2'],
        [null, null, 'a0'],
    ])('treats null as the start or the end of the list (%s, %s)', (before, after, expected) => {
        expect(generateOrderKeyBetween(before, after)).toBe(expected)
    })

    test.each([
        ['a1', 'a1'],
        ['a2', 'a1'],
    ])('rejects neighbors that are equal or reversed (%s, %s)', (before, after) => {
        expect(() => generateOrderKeyBetween(before, after)).toThrow(
            new TodoistArgumentError(
                `Cannot generate an order key between "${before}" and "${after}": before must sort strictly before after.`,
            ),
        )
    })

    test('accepts a key of 100 characters, the most the API accepts', () => {
        expect(generateOrderKeyBetween(`a1${'z'.repeat(97)}`, 'a2')).toHaveLength(100)
    })

    test('rejects a key longer than the API accepts', () => {
        expect(() => generateOrderKeyBetween(`a1${'z'.repeat(98)}`, 'a2')).toThrow(
            new TodoistArgumentError(
                'The new order key is 101 characters long, and the Todoist API accepts at most 100. Give the whole list new keys instead.',
            ),
        )
    })
})

describe('generateOrderKeysBetween', () => {
    test('returns increasing keys inside the gap', () => {
        expect(generateOrderKeysBetween('a1', 'a2', 3)).toEqual(['a1G', 'a1V', 'a1l'])
    })

    test('starts an empty list', () => {
        expect(generateOrderKeysBetween(null, null, 3)).toEqual(['a0', 'a1', 'a2'])
    })

    test('returns no keys for a count of 0', () => {
        expect(generateOrderKeysBetween('a1', 'a2', 0)).toEqual([])
    })

    test('rejects reversed neighbors', () => {
        expect(() => generateOrderKeysBetween('a2', 'a1', 2)).toThrow(/before must sort strictly/)
    })

    test.each([-1, 2.5, NaN])(
        'rejects a count that is not a whole number of 0 or more (%s)',
        (count) => {
            expect(() => generateOrderKeysBetween('a1', null, count)).toThrow(
                new TodoistArgumentError(
                    `Cannot generate ${count} order keys: count must be a whole number, 0 or more.`,
                ),
            )
        },
    )

    test('rejects keys longer than the API accepts', () => {
        expect(() => generateOrderKeysBetween(`a1${'z'.repeat(98)}`, 'a2', 2)).toThrow(
            /accepts at most 100/,
        )
    })
})

describe('compareOrderKeys', () => {
    test('compares by code unit, not by locale', () => {
        expect(['a0', 'Zz', 'a1'].sort(compareOrderKeys)).toEqual(['Zz', 'a0', 'a1'])
    })

    test('puts a missing key last', () => {
        const items = [
            { id: 'missing', orderKey: undefined },
            { id: 'second', orderKey: 'a1' },
            { id: 'null', orderKey: null },
            { id: 'first', orderKey: 'a0' },
        ]

        const sorted = items.sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey))

        expect(sorted.map((item) => item.id)).toEqual(['first', 'second', 'missing', 'null'])
    })

    test('returns 0 for equal keys', () => {
        expect(compareOrderKeys('a1', 'a1')).toBe(0)
    })
})
