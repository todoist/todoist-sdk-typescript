import { toIntlTimeZone } from '../index'

describe('toIntlTimeZone', () => {
    test.each([
        // Todoist's fixed offsets run in whole hours from GMT -12:00 to GMT +13:00.
        ['GMT -6:00', '-06:00'],
        ['GMT +5:00', '+05:00'],
        ['GMT -12:00', '-12:00'],
        ['GMT +13:00', '+13:00'],
        // Names `Intl` already accepts, including Todoist's plain `GMT`, are left alone.
        ['GMT', 'GMT'],
        ['UTC', 'UTC'],
        ['America/Chicago', 'America/Chicago'],
        ['Etc/GMT+6', 'Etc/GMT+6'],
        // Only Todoist's own spelling is rewritten.
        ['GMT-6', 'GMT-6'],
    ])('reads %j as %j', (timeZone, expected) => {
        expect(toIntlTimeZone(timeZone)).toBe(expected)
    })

    test.each([
        ['GMT -6:00', 'GMT-06:00'],
        ['GMT +13:00', 'GMT+13:00'],
    ])('gives Intl the offset of %j', (timeZone, offset) => {
        const zoneName = new Intl.DateTimeFormat('en-US', {
            timeZone: toIntlTimeZone(timeZone),
            timeZoneName: 'longOffset',
        })
            .formatToParts(Date.UTC(2026, 11, 13))
            .find((part) => part.type === 'timeZoneName')?.value

        expect(zoneName).toBe(offset)
    })
})
