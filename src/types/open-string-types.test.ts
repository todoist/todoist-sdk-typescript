import type {
    ActivityEventType,
    ActivityObjectEventType,
    ActivityObjectType,
    InsightsEventType,
    InsightsObjectType,
} from '..'

// The assertions here are the types: `npm run type-check` compiles this file, so a type that stops
// accepting a string it doesn't list fails the check.
describe('open string types', () => {
    test('accept values the SDK does not list', () => {
        const anyString: string = 'section:moved'
        const values: [
            ActivityObjectType,
            ActivityEventType,
            ActivityObjectEventType,
            ActivityObjectEventType,
            InsightsObjectType,
            InsightsEventType,
        ] = ['section', 'reordered', 'section:reordered', anyString, 'SECTION', 'MOVED']
        expect(values).toHaveLength(6)
    })

    test('still reject values that are not strings', () => {
        // @ts-expect-error a number is not an object:event filter
        const value: ActivityObjectEventType = 42
        expect(value).toBe(42)
    })
})
