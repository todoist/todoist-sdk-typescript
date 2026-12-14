import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// Vitest doesn't type-check, and `npm run type-check` leaves tests out, so these compile a
// consumer file against the exported types to catch a type that stops accepting a value.
const CONSUMER_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '__consumer__.ts')

function typeErrors(source: string): string[] {
    const options: ts.CompilerOptions = {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        target: ts.ScriptTarget.ES2017,
    }
    const host = ts.createCompilerHost(options)
    const { getSourceFile, fileExists } = host
    host.fileExists = (name) => name === CONSUMER_FILE || fileExists.call(host, name)
    host.getSourceFile = (name, languageVersion, ...rest) =>
        name === CONSUMER_FILE
            ? ts.createSourceFile(name, source, languageVersion)
            : getSourceFile.call(host, name, languageVersion, ...rest)
    const program = ts.createProgram([CONSUMER_FILE], options, host)
    return ts
        .getPreEmitDiagnostics(program)
        .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
}

const IMPORTS = `import type {
    ActivityEventType,
    ActivityObjectEventType,
    ActivityObjectType,
    InsightsEventType,
    InsightsObjectType,
} from '.'`

describe('open string types', () => {
    test('accept values the SDK does not list', () => {
        const errors = typeErrors(`${IMPORTS}
            declare const anyString: string
            export const values: [
                ActivityObjectType,
                ActivityEventType,
                ActivityObjectEventType,
                ActivityObjectEventType,
                InsightsObjectType,
                InsightsEventType,
            ] = ['section', 'reordered', 'section:reordered', anyString, 'SECTION', 'MOVED']
        `)

        expect(errors).toEqual([])
    })

    test('still reject values that are not strings', () => {
        const errors = typeErrors(`${IMPORTS}
            export const value: ActivityObjectEventType = 42
        `)

        expect(errors).toEqual(["Type '42' is not assignable to type 'ActivityObjectEventType'."])
    })
})
