import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { API_VERSION } from './endpoints'

const SRC = join(import.meta.dirname, '..')

// API minor versions (v1.6, v1.12) are not public: each can break what came before it, and
// includes the breaks of every earlier minor. Each entry moves one area of the SDK onto one.
const REVIEWED_MINOR_VERSIONS = [{ file: 'consts/endpoints.ts', version: 'v1.6' }]

const GUIDANCE =
    'API minor versions are not public and each one can break the SDK. See "API versions" in .agents/checks/architecture.md.'

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return sourceFiles(path)
        return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : []
    })
}

describe('API versions', () => {
    test('API_VERSION is a major version', () => {
        expect(API_VERSION, `${GUIDANCE} Move one area at a time instead.`).toMatch(/^v\d+$/)
    })

    test('only reviewed API minor versions are requested', () => {
        const found = sourceFiles(SRC).flatMap((path) =>
            [...readFileSync(path, 'utf8').matchAll(/['"`]\/api\/(v\d+\.\d+)\//g)].map(
                ([, version]) => ({ file: relative(SRC, path), version }),
            ),
        )

        expect(
            found,
            `${GUIDANCE} Then add the reviewed version to REVIEWED_MINOR_VERSIONS.`,
        ).toEqual(REVIEWED_MINOR_VERSIONS)
    })
})
