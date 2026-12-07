import { createMultipartBody, toFilePart, type UploadFile } from '@todoist/sdk-core'
import { request } from '../transport/http-client'
import { TodoistArgumentError } from '../types/errors'
import type { CustomFetch, CustomHeaders } from '../types/http'
import { withTodoistArgumentError } from './request-helpers'

/** sdk-core's own wording for bytes without a name, used for a stream too. */
const STREAM_FILE_NAME_REQUIRED = 'fileName is required when uploading bytes or a stream'

type UploadMultipartFileArgs = {
    baseUrl: string
    authToken: string
    endpoint: string
    file: Buffer | NodeJS.ReadableStream | string | Blob
    fileName?: string
    additionalFields: Record<string, string | number | boolean>
    requestId?: string
    /** Extra headers sent with the upload. Cannot replace `Authorization`, `X-Request-Id` or `Content-Type`. */
    customHeaders?: CustomHeaders
    customFetch?: CustomFetch
}

/**
 * Wraps a Node readable stream as a web `ReadableStream`, which sdk-core's
 * multipart body takes. The file is never buffered, so the request is sent
 * with `Transfer-Encoding: chunked`.
 *
 * Driven by hand rather than with `ReadableStream.from`, which is absent from
 * this project's DOM lib types and is still missing in some browsers, or
 * `Readable.toWeb`, which would drag a Node-only import into a module that
 * browsers also load.
 */
function toWebStream(file: NodeJS.ReadableStream): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder()

    async function* chunks(): AsyncGenerator<Uint8Array> {
        for await (const chunk of file) {
            yield typeof chunk === 'string' ? encoder.encode(chunk) : new Uint8Array(chunk)
        }
    }

    const iterator = chunks()

    return new ReadableStream<Uint8Array>({
        async pull(controller) {
            const { value, done } = await iterator.next()
            if (done) {
                controller.close()
                return
            }
            controller.enqueue(value)
        },
        async cancel(reason) {
            await iterator.return?.(reason)
        },
    })
}

/**
 * Resolves the SDK's file inputs to one sdk-core uploads: a path to a lazily
 * read `Blob` named after the file, and a Node stream to a web stream. A `Blob`
 * and a `Buffer` (a `Uint8Array`) go as they are.
 */
async function toUploadFile(
    file: UploadMultipartFileArgs['file'],
    fileName: string | undefined,
): Promise<{ file: UploadFile; fileName: string | undefined }> {
    if (file instanceof Blob || file instanceof Uint8Array) {
        return { file, fileName }
    }
    if (typeof file === 'string') {
        // File path: Node-only, so imported lazily, only when a path is given.
        // Bundlers still follow the import, so the package's `browser` field
        // maps `fs` and `path` to empty modules for a browser build.
        const [fsModule, pathModule] = await Promise.all([import('fs'), import('path')])
        // `openAsBlob` reads the file lazily, so a large upload is not pulled
        // into memory, and the resulting body still has a known length.
        return {
            file: await fsModule.openAsBlob(file),
            fileName: fileName || pathModule.basename(file),
        }
    }
    // Checked before the adapter is made: a web stream starts pulling as soon as
    // it exists, which would leave the caller's stream half read.
    if (!fileName) {
        throw new TodoistArgumentError(STREAM_FILE_NAME_REQUIRED)
    }
    return { file: toWebStream(file), fileName }
}

/**
 * Uploads a file as `multipart/form-data`: the file in the `file` field, then
 * the `additionalFields`.
 *
 * The body is sdk-core's multipart body, sent through {@link request}, so the
 * upload carries the bearer token, the caller's request id and custom headers,
 * and fails with a `TodoistRequestError` like any other API request. A body
 * built from a `Blob`, a `Buffer` or a path has a known length and can be
 * retried; one built from a stream is sent once, as it can only be read once.
 *
 * The file can be a `Blob` or `File` (browser and Node), or in Node a `Buffer`,
 * a readable stream or a file path. A `Buffer` or a stream needs `fileName`;
 * a path or a `File` supplies its own. The media type is the `Blob`'s, or one
 * inferred from the file name.
 *
 * @returns The response data, camel-cased.
 * @throws {TodoistArgumentError} For a `Buffer` or stream without `fileName`.
 * @throws {TodoistRequestError} If the upload fails.
 */
export async function uploadMultipartFile(args: UploadMultipartFileArgs): Promise<unknown> {
    const {
        baseUrl,
        authToken,
        endpoint,
        additionalFields,
        requestId,
        customHeaders,
        customFetch,
    } = args

    const { file, fileName } = await toUploadFile(args.file, args.fileName)
    const body = withTodoistArgumentError(() =>
        createMultipartBody({ file: toFilePart(file, { fileName }), fields: additionalFields }),
    )

    const response = await request<unknown>({
        httpMethod: 'POST',
        baseUri: baseUrl,
        relativePath: endpoint,
        apiToken: authToken,
        body,
        requestId,
        customHeaders,
        customFetch,
    })
    return response.data
}
