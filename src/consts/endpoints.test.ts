import { readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { API_VERSION } from './endpoints'

const SRC = join(import.meta.dirname, '..')

type MinorVersionUse = { file: string; version: string }

// API minor versions (v1.6, v1.12) are not public: each can break what came before it, and
// includes the breaks of every earlier minor. Each entry moves one area of the SDK onto one.
const REVIEWED_MINOR_VERSIONS: MinorVersionUse[] = [
    { file: 'consts/endpoints.ts', version: 'v1.6' },
    { file: 'consts/endpoints.ts', version: 'v1.12' },
]

const GUIDANCE =
    'API minor versions are not public and each one can break the SDK. See "API versions" in .agents/checks/architecture.md.'

function byFileAndVersion(a: MinorVersionUse, b: MinorVersionUse): number {
    return `${a.file} ${a.version}`.localeCompare(`${b.file} ${b.version}`)
}

describe('API versions', () => {
    test('API_VERSION is a major version', () => {
        expect(API_VERSION, `${GUIDANCE} Move one area at a time instead.`).toMatch(/^v\d+$/)
    })

    test('only reviewed API minor versions are requested', () => {
        const found = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
            .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
            .flatMap((file) =>
                [
                    ...readFileSync(join(SRC, file), 'utf8').matchAll(/['"`]\/api\/(v\d+\.\d+)\//g),
                ].map(([, version]) => ({ file: file.split(sep).join('/'), version })),
            )

        expect(
            found.sort(byFileAndVersion),
            `${GUIDANCE} Then add the reviewed version to REVIEWED_MINOR_VERSIONS.`,
        ).toEqual([...REVIEWED_MINOR_VERSIONS].sort(byFileAndVersion))
    })
})
