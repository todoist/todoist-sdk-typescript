import {
    createOAuthClient,
    generateState,
    type OAuthClient,
    type OAuthToken,
} from '@todoist/sdk-core/oauth'
import {
    getAuthBaseUri,
    getSyncBaseUri,
    ENDPOINT_AUTHORIZATION,
    ENDPOINT_GET_TOKEN,
    ENDPOINT_REVOKE,
    ENDPOINT_REGISTER,
    ENDPOINT_REST_ACCESS_TOKENS_MIGRATE,
} from './consts/endpoints'
import { resolveFetch } from './transport/default-fetch'
import { request, toTodoistError } from './transport/http-client'
import { TodoistRequestError } from './types'
import { CustomFetch } from './types/http'

/**
 * Options for authentication functions
 */
export type AuthOptions = {
    baseUrl?: string
    customFetch?: CustomFetch
}

/** Available OAuth2 permission scopes. */
export const PERMISSIONS = [
    'task:add',
    'data:read',
    'data:read_write',
    'data:delete',
    'project:delete',
    'backups:read',
    'billing:read',
    'billing:read_write',
    'dev:app_console',
] as const
/**
 * Permission scope that can be requested during OAuth2 authorization.
 * @see {@link https://developer.todoist.com/api/v1/#tag/Authorization}
 */
export type Permission = (typeof PERMISSIONS)[number]

/** Supported token endpoint authentication methods for dynamic client registration. */
export const TOKEN_ENDPOINT_AUTH_METHODS = [
    'client_secret_post',
    'client_secret_basic',
    'none',
] as const
/**
 * Authentication method used at the token endpoint.
 * @see {@link https://datatracker.ietf.org/doc/html/rfc7591#section-2 RFC 7591 Section 2}
 */
export type TokenEndpointAuthMethod = (typeof TOKEN_ENDPOINT_AUTH_METHODS)[number]

/**
 * Parameters for registering a new OAuth client via Dynamic Client Registration.
 * @see {@link https://datatracker.ietf.org/doc/html/rfc7591 RFC 7591}
 */
export type ClientRegistrationRequest = {
    redirectUris: string[]
    clientName?: string
    clientUri?: string
    logoUri?: string
    scope?: readonly Permission[]
    grantTypes?: string[]
    responseTypes?: string[]
    tokenEndpointAuthMethod?: TokenEndpointAuthMethod
}

type RawClientRegistrationResponse = {
    clientId: string
    clientSecret?: string
    clientName: string
    redirectUris: string[]
    scope?: string
    grantTypes: string[]
    responseTypes: string[]
    tokenEndpointAuthMethod: string
    clientIdIssuedAt?: number
    clientSecretExpiresAt?: number
    clientUri?: string
    logoUri?: string
}

/**
 * Response from a successful dynamic client registration.
 * @see {@link https://datatracker.ietf.org/doc/html/rfc7591#section-3.2.1 RFC 7591 Section 3.2.1}
 */
export type ClientRegistrationResponse = Omit<
    RawClientRegistrationResponse,
    'clientIdIssuedAt' | 'clientSecretExpiresAt' | 'scope'
> & {
    scope?: Permission[]
    clientIdIssuedAt?: Date
    /** `null` indicates the client secret never expires. Absent when no secret is issued. */
    clientSecretExpiresAt?: Date | null
}

/**
 * Parameters required to exchange an authorization code for an access token.
 * @see https://developer.todoist.com/api/v1/#tag/Authorization/OAuth
 */
export type AuthTokenRequestArgs = {
    clientId: string
    clientSecret: string
    code: string
}
/**
 * Response from a successful OAuth2 token exchange.
 * @see https://developer.todoist.com/api/v1/#tag/Authorization/OAuth
 */
export type AuthTokenResponse = {
    accessToken: string
    tokenType: string
    /**
     * Refresh token for use with {@link refreshAuthToken}.
     *
     * Only present when the OAuth app has refresh tokens enabled — the default
     * for new apps, and immutable once on. Apps without it receive a long-lived
     * access token and no refresh token.
     */
    refreshToken?: string
    /** Access token lifetime in seconds. */
    expiresIn?: number
    /** Space-separated granted scopes, when returned. */
    scope?: string
}

/**
 * Parameters required to exchange a refresh token for a new access token.
 * @see https://developer.todoist.com/api/v1/#tag/Authorization/OAuth
 */
export type RefreshTokenRequestArgs = {
    clientId: string
    /**
     * Client secret. Required for confidential clients; omit for public clients
     * registered with `tokenEndpointAuthMethod: 'none'`.
     */
    clientSecret?: string
    refreshToken: string
}

/**
 * Parameters required to revoke a token using RFC 7009 compliant endpoint.
 * @see https://developer.todoist.com/api/v1/#tag/Authorization
 */
export type RevokeTokenRequestArgs = {
    clientId: string
    clientSecret: string
    token: string
}

/**
 * Parameters required to migrate a personal API token to an OAuth token.
 */
export type MigratePersonalTokenArgs = {
    /** The unique Client ID of the registered Todoist application. */
    clientId: string
    /** The unique Client Secret of the registered Todoist application. */
    clientSecret: string
    /** The personal API token obtained from email/password authentication. */
    personalToken: string
    /** Scopes for the new OAuth token. */
    scope: readonly Permission[]
}

/**
 * Response from a successful personal token migration.
 */
export type MigratePersonalTokenResponse = {
    /** The new OAuth access token, or null if migration failed. */
    accessToken: string | null
    /** The token type (always 'Bearer'). */
    tokenType: string
    /** Token expiration time in seconds. */
    expiresIn: number
}

/**
 * sdk-core's OAuth client for Todoist's authorization server. The token and
 * revoke endpoints get their parameters as JSON, as they always have. Errors
 * reject as a {@link TodoistRequestError}.
 */
function getOAuthClient(options?: AuthOptions): OAuthClient {
    return createOAuthClient({
        baseUrl: getAuthBaseUri(options?.baseUrl),
        endpoints: {
            authorize: ENDPOINT_AUTHORIZATION,
            token: ENDPOINT_GET_TOKEN,
            // Revocation is served by the API rather than the authorization server.
            revoke: `${getSyncBaseUri(options?.baseUrl)}${ENDPOINT_REVOKE}`,
            registration: ENDPOINT_REGISTER,
        },
        bodyType: 'json',
        fetch: resolveFetch(options?.customFetch),
        createError: toTodoistError,
    })
}

/**
 * sdk-core's token as an {@link AuthTokenResponse}. Todoist only issues bearer
 * tokens, and always says so; the fallback only keeps `tokenType` a string.
 */
function toAuthTokenResponse(token: OAuthToken): AuthTokenResponse {
    return { ...token, tokenType: token.tokenType ?? 'Bearer' }
}

/**
 * Generates a random state parameter for OAuth2 authorization.
 * The state parameter helps prevent CSRF attacks.
 *
 * @example
 * ```typescript
 * const state = getAuthStateParameter()
 * // Store state in session
 * const authUrl = getAuthorizationUrl({ clientId, permissions: ['data:read'], state })
 * ```
 *
 * @returns 128 random bits as 32 hex characters
 */
export function getAuthStateParameter(): string {
    return generateState()
}

/**
 * Generates the authorization URL for the OAuth2 flow.
 *
 * The `clientId` can be either a traditional client ID string (e.g. from
 * {@link registerClient}) or an HTTPS URL pointing to a client metadata document,
 * as defined in {@link https://drafts.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/ RFC draft-ietf-oauth-client-id-metadata-document}.
 *
 * @example
 * ```typescript
 * const url = getAuthorizationUrl({
 *   clientId: 'your-client-id',
 *   permissions: ['data:read', 'task:add'],
 *   state,
 * })
 * // Redirect user to url
 * ```
 *
 * @returns The full authorization URL to redirect users to
 * @see https://developer.todoist.com/api/v1/#tag/Authorization/OAuth
 */
export function getAuthorizationUrl({
    clientId,
    permissions,
    state,
    baseUrl,
}: {
    clientId: string
    permissions: readonly Permission[]
    state: string
    baseUrl?: string
}): string {
    if (!permissions?.length) {
        throw new Error('At least one scope value should be passed for permissions.')
    }

    return getOAuthClient({ baseUrl }).getAuthorizationUrl({
        clientId,
        scopes: permissions,
        scopeSeparator: ',',
        state,
    })
}

/**
 * Exchanges an authorization code for an access token.
 *
 * @example
 * ```typescript
 * const { accessToken } = await getAuthToken({
 *   clientId: 'your-client-id',
 *   clientSecret: 'your-client-secret',
 *   code: authCode
 * })
 * ```
 *
 * @returns The access token response
 * @throws {@link TodoistRequestError} If the token exchange fails, with the
 * server's `error_description` as its message when it gives one
 */
export async function getAuthToken(
    args: AuthTokenRequestArgs,
    options?: AuthOptions,
): Promise<AuthTokenResponse> {
    if (typeof options === 'string') {
        throw new TypeError(
            'Passing baseUrl as a string is no longer supported. Use an options object instead: getAuthToken(args, { baseUrl })',
        )
    }

    const token = await getOAuthClient(options).exchangeCode({
        clientId: args.clientId,
        clientSecret: args.clientSecret,
        code: args.code,
    })
    return toAuthTokenResponse(token)
}

/**
 * Exchanges a refresh token for a new access token using the OAuth2
 * `refresh_token` grant.
 *
 * Only relevant for OAuth apps that have refresh tokens enabled (the default for
 * new apps). Apps without them never receive a `refreshToken` from
 * {@link getAuthToken}, so they have nothing to pass here — their access tokens
 * are long-lived instead.
 *
 * Omit `clientSecret` for public clients registered with
 * `tokenEndpointAuthMethod: 'none'`.
 *
 * @example
 * ```typescript
 * const { accessToken, refreshToken } = await refreshAuthToken({
 *   clientId: 'your-client-id',
 *   clientSecret: 'your-client-secret',
 *   refreshToken: storedRefreshToken,
 * })
 * ```
 *
 * @returns The refreshed token. The server rotates the refresh token, so the
 * response carries a new `refreshToken` — persist it in place of the old one.
 * @throws {@link TodoistRequestError} If the refresh fails, with the server's
 * `error_description` as its message when it gives one
 */
export async function refreshAuthToken(
    args: RefreshTokenRequestArgs,
    options?: AuthOptions,
): Promise<AuthTokenResponse> {
    const token = await getOAuthClient(options).refreshToken({
        clientId: args.clientId,
        clientSecret: args.clientSecret,
        refreshToken: args.refreshToken,
    })
    return toAuthTokenResponse(token)
}

/**
 * Revokes a token using the RFC 7009 OAuth 2.0 Token Revocation standard.
 *
 * The client credentials go in an `Authorization: Basic` header, as RFC 7009
 * describes.
 *
 * @example
 * ```typescript
 * await revokeToken({
 *   clientId: 'your-client-id',
 *   clientSecret: 'your-client-secret',
 *   token: 'access-token-to-revoke'
 * })
 * ```
 *
 * @returns `true` once the server has revoked the token
 * @throws {@link TodoistRequestError} If the revocation fails
 * @see https://datatracker.ietf.org/doc/html/rfc7009
 * @see https://developer.todoist.com/api/v1/#tag/Authorization
 */
export async function revokeToken(
    args: RevokeTokenRequestArgs,
    options?: AuthOptions,
): Promise<boolean> {
    if (typeof options === 'string') {
        throw new TypeError(
            'Passing baseUrl as a string is no longer supported. Use an options object instead: revokeToken(args, { baseUrl })',
        )
    }
    await getOAuthClient(options).revokeToken({
        clientId: args.clientId,
        clientSecret: args.clientSecret,
        token: args.token,
        tokenTypeHint: 'access_token',
    })
    return true
}

/**
 * Migrates a personal API token to an OAuth access token.
 *
 * This allows applications to transition users from personal API tokens
 * to proper OAuth tokens without requiring the user to go through the
 * full OAuth authorization flow.
 *
 * @example
 * ```typescript
 * const { accessToken } = await migratePersonalToken({
 *   clientId: 'your-client-id',
 *   clientSecret: 'your-client-secret',
 *   personalToken: 'user-personal-token',
 *   scope: 'data:read_write,data:delete'
 * })
 * ```
 *
 * @returns The new OAuth token response
 * @throws {@link TodoistRequestError} If the migration fails
 */
export async function migratePersonalToken(
    args: MigratePersonalTokenArgs,
    options?: AuthOptions,
): Promise<MigratePersonalTokenResponse> {
    const baseUrl = options?.baseUrl
    const customFetch = options?.customFetch

    try {
        const response = await request<MigratePersonalTokenResponse>({
            httpMethod: 'POST',
            baseUri: getSyncBaseUri(baseUrl),
            relativePath: ENDPOINT_REST_ACCESS_TOKENS_MIGRATE,
            apiToken: undefined,
            payload: { ...args, scope: args.scope.join(',') },
            customFetch,
        })

        if (response.status !== 200 || !response.data?.accessToken) {
            throw new TodoistRequestError(
                'Personal token migration failed.',
                response.status,
                response.data,
            )
        }

        return response.data
    } catch (error) {
        const err = error as TodoistRequestError
        throw new TodoistRequestError(
            'Personal token migration failed.',
            err.httpStatusCode,
            err.responseData,
        )
    }
}

/**
 * Registers a new OAuth client via Dynamic Client Registration (RFC 7591).
 *
 * @example
 * ```typescript
 * const client = await registerClient({
 *   redirectUris: ['https://example.com/callback'],
 *   clientName: 'My App',
 *   scope: ['data:read_write', 'task:add'],
 * })
 * // Use client.clientId and client.clientSecret for OAuth flows
 * ```
 *
 * @returns The registered client details
 * @throws {@link TodoistRequestError} If the registration fails, with the
 * server's `error_description` as its message when it gives one
 * @see {@link https://datatracker.ietf.org/doc/html/rfc7591 RFC 7591}
 */
export async function registerClient(
    args: ClientRegistrationRequest,
    options?: AuthOptions,
): Promise<ClientRegistrationResponse> {
    const registration = await getOAuthClient(options).registerClient(args)
    return registration as ClientRegistrationResponse
}
