import { ENDPOINT_REST_UPLOADS } from '../consts/endpoints'
import { download, isSuccess, request } from '../transport/http-client'
import type { Attachment, Comment } from '../types/comments'
import type { FileResponse } from '../types/http'
import type { DeleteUploadArgs, UploadFileArgs } from '../types/uploads'
import { uploadMultipartFile } from '../utils/multipart-upload'
import { validateAttachment } from '../utils/validators'
import { BaseClient } from './base-client'

/**
 * First-party origin that serves attachment downloads behind Bearer auth.
 * It redirects to the CDN, and the token is dropped on that hop.
 */
const AUTHENTICATED_ATTACHMENT_ORIGIN = 'https://files.todoist.com'

/**
 * CDN origins that serve attachments via pre-signed URLs. These are
 * third-party infrastructure and must never receive the auth token.
 */
const CDN_ATTACHMENT_ORIGINS = new Set([
    'https://todoist.b-cdn.net',
    'https://d1ysz50cxb9zwl.cloudfront.net',
])

/**
 * Internal sub-client handling upload + attachment endpoints
 * (file upload, upload delete, attachment view).
 *
 * Instantiated by `TodoistApi`; every public upload method on
 * `TodoistApi` delegates here. See `todoist-api.ts` for user-facing
 * JSDoc.
 */
export class UploadClient extends BaseClient {
    async uploadFile(args: UploadFileArgs, requestId?: string): Promise<Attachment> {
        const additionalFields: Record<string, string | number | boolean> = {}
        if (args.projectId) {
            additionalFields.project_id = args.projectId
        }

        const data = await uploadMultipartFile({
            baseUrl: this.syncApiBase,
            authToken: this.authToken,
            endpoint: ENDPOINT_REST_UPLOADS,
            file: args.file,
            fileName: args.fileName,
            additionalFields: additionalFields,
            requestId: requestId,
            customFetch: this.customFetch,
            customHeaders: this.customHeaders,
        })

        return validateAttachment(data)
    }

    async deleteUpload(args: DeleteUploadArgs, requestId?: string): Promise<boolean> {
        const response = await request({
            httpMethod: 'DELETE',
            baseUri: this.syncApiBase,
            relativePath: ENDPOINT_REST_UPLOADS,
            apiToken: this.authToken,
            customFetch: this.customFetch,
            customHeaders: this.customHeaders,
            payload: args,
            requestId: requestId,
        })
        return isSuccess(response)
    }

    async viewAttachment(commentOrUrl: Comment | string): Promise<FileResponse> {
        let fileUrl: string

        if (typeof commentOrUrl === 'string') {
            fileUrl = commentOrUrl
        } else {
            if (!commentOrUrl.fileAttachment?.fileUrl) {
                throw new Error('Comment does not have a file attachment')
            }
            fileUrl = commentOrUrl.fileAttachment.fileUrl
        }

        // Only allow known attachment origins, and only attach the auth token to the
        // first-party authenticated one. Comparing origins rather than hostnames also pins
        // https and the default port, so the token never goes out in cleartext, to other
        // todoist.com hosts (e.g. api.todoist.com) or to third-party CDN infrastructure.
        // The protocol is checked too: a `blob:` URL reports the origin it embeds.
        // The checked URL, not the raw string, is what gets fetched: a `customFetch` that
        // parses URLs differently (`\` or userinfo) could otherwise reach another host.
        const url = new URL(fileUrl)
        const isAuthenticatedHost = url.origin === AUTHENTICATED_ATTACHMENT_ORIGIN
        if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            (!isAuthenticatedHost && !CDN_ATTACHMENT_ORIGINS.has(url.origin))
        ) {
            throw new Error(
                'Attachment URLs must be on a known Todoist attachment host, over https on the default port',
            )
        }

        // sdk-core follows the files.todoist.com -> CDN redirect itself and drops
        // the token at the change of origin, whatever `customFetch` would do.
        // The caller's custom headers stay with API requests and aren't sent here.
        return download({
            url: url.href,
            // Only the first-party origin gets the token; a CDN URL is pre-signed.
            apiToken: isAuthenticatedHost ? this.authToken : undefined,
            customFetch: this.customFetch,
        })
    }
}
