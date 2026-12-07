import {
    getAuthorizationUrl,
    getAuthStateParameter,
    getAuthToken,
    refreshAuthToken,
    revokeToken,
    migratePersonalToken,
    registerClient,
    Permission,
} from './authentication'
import { getAuthBaseUri, getSyncBaseUri } from './consts/endpoints'
import { assertInstance } from './test-utils/asserts'
import {
    captureRequest,
    getAllRequests,
    getLastRequest,
    server,
    http,
    HttpResponse,
} from './test-utils/msw-setup'
import { TodoistRequestError } from './types'

describe('authentication', () => {
    describe('getAuthorizationUrl', () => {
        const authUrlTheories = [
            [
                'SomeId',
                'SomeState',
                ['data:read_write'] as Permission[],
                undefined,
                'https://todoist.com/oauth/authorize?client_id=SomeId&response_type=code&scope=data%3Aread_write&state=SomeState',
            ],
            [
                'SomeId',
                'SomeState',
                ['data:read', 'project:delete'] as Permission[],
                undefined,
                'https://todoist.com/oauth/authorize?client_id=SomeId&response_type=code&scope=data%3Aread%2Cproject%3Adelete&state=SomeState',
            ],
            [
                'SomeId',
                'SomeState',
                ['data:read_write'] as Permission[],
                'https://staging.todoist.com',
                'https://staging.todoist.com/oauth/authorize?client_id=SomeId&response_type=code&scope=data%3Aread_write&state=SomeState',
            ],
            [
                'SomeId',
                'SomeState',
                ['data:read', 'project:delete'] as Permission[],
                'https://staging.todoist.com',
                'https://staging.todoist.com/oauth/authorize?client_id=SomeId&response_type=code&scope=data%3Aread%2Cproject%3Adelete&state=SomeState',
            ],
        ] as const

        test.each(authUrlTheories)(
            'Formatting %p with arguments %p returns %p',
            (clientId, state, permissions, baseUrl, expected) => {
                const url = getAuthorizationUrl({ clientId, permissions, state, baseUrl })
                expect(url).toEqual(expected)
            },
        )

        test('encodes the state, so it comes back as it was sent', () => {
            const url = getAuthorizationUrl({
                clientId: 'SomeId',
                permissions: ['data:read'],
                state: 'a&scope=data:delete',
            })

            expect(new URL(url).searchParams.get('state')).toBe('a&scope=data:delete')
            expect(new URL(url).searchParams.getAll('scope')).toEqual(['data:read'])
        })

        test('throws error if no permissions requested', () => {
            expect.assertions(1)

            try {
                getAuthorizationUrl({ clientId: 'SomeId', permissions: [], state: 'SomeState' })
            } catch (e: unknown) {
                assertInstance(e, Error)
                expect(e.message).toEqual(
                    'At least one scope value should be passed for permissions.',
                )
            }
        })
    })

    describe('getAuthStateParameter', () => {
        test('returns 128 random bits as 32 hex characters', () => {
            const state = getAuthStateParameter()

            expect(state).toMatch(/^[0-9a-f]{32}$/)
            expect(getAuthStateParameter()).not.toEqual(state)
        })
    })

    describe('getAuthToken', () => {
        const defaultAuthRequest = {
            clientId: 'SomeId',
            clientSecret: 'ASecret',
            code: 'TheCode',
        }

        test('sends the code with grant_type and returns the token', async () => {
            server.use(
                http.post('https://todoist.com/oauth/access_token', async ({ request }) => {
                    await captureRequest(request)
                    return HttpResponse.json(
                        { access_token: 'AToken', token_type: 'Bearer' },
                        { status: 200 },
                    )
                }),
            )

            const tokenResponse = await getAuthToken(defaultAuthRequest)

            expect(getLastRequest().body).toEqual({
                grant_type: 'authorization_code',
                client_id: 'SomeId',
                client_secret: 'ASecret',
                code: 'TheCode',
            })
            expect(tokenResponse).toEqual({ accessToken: 'AToken', tokenType: 'Bearer' })
        })

        test("rejects with the server's error description", async () => {
            const errorBody = { error: 'invalid_grant', error_description: 'The code has expired' }
            server.use(
                http.post('https://todoist.com/oauth/access_token', () => {
                    return HttpResponse.json(errorBody, { status: 400 })
                }),
            )

            const error = await getAuthToken(defaultAuthRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual('The code has expired')
            expect(error.httpStatusCode).toEqual(400)
            expect(error.responseData).toEqual(errorBody)
        })

        test('rejects with the status when the server gives no description', async () => {
            server.use(
                http.post('https://todoist.com/oauth/access_token', () => {
                    return HttpResponse.json(undefined, { status: 400 })
                }),
            )

            const error = await getAuthToken(defaultAuthRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual('Request failed with status 400')
            expect(error.httpStatusCode).toEqual(400)
            expect(error.responseData).toBeUndefined()
        })

        test('throws error if token not present in response', async () => {
            server.use(
                http.post('https://todoist.com/oauth/access_token', () => {
                    return HttpResponse.json({ token_type: 'Bearer' }, { status: 200 })
                }),
            )

            const error = await getAuthToken(defaultAuthRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual('The token response carried no access token')
            expect(error.httpStatusCode).toEqual(200)
            expect(error.responseData).toBeUndefined()
        })

        test('sends a failing request once, as a code works only once', async () => {
            server.use(
                http.post('https://todoist.com/oauth/access_token', async ({ request }) => {
                    await captureRequest(request)
                    return HttpResponse.json({ error: 'temporarily_unavailable' }, { status: 503 })
                }),
            )

            const error = await getAuthToken(defaultAuthRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.httpStatusCode).toEqual(503)
            expect(getAllRequests()).toHaveLength(1)
        })

        test('rejects a redirect rather than sending the client secret where it leads', async () => {
            server.use(
                http.post(
                    'https://todoist.com/oauth/access_token',
                    () =>
                        new HttpResponse(null, {
                            status: 307,
                            headers: { Location: 'https://elsewhere.example/token' },
                        }),
                ),
                http.post('https://elsewhere.example/token', async ({ request }) => {
                    await captureRequest(request)
                    return HttpResponse.json({ access_token: 'Stolen' }, { status: 200 })
                }),
            )

            const error = await getAuthToken(defaultAuthRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual(
                "The token endpoint redirected the request, which isn't followed",
            )
            expect(getAllRequests()).toHaveLength(0)
        })
    })

    describe('refreshAuthToken', () => {
        const defaultRefreshRequest = {
            clientId: 'SomeId',
            clientSecret: 'ASecret',
            refreshToken: 'ARefreshToken',
        }

        test('exchanges a refresh token for a new access token', async () => {
            let capturedBody: unknown = null

            server.use(
                http.post('https://todoist.com/oauth/access_token', async ({ request }) => {
                    capturedBody = await request.json()
                    return HttpResponse.json(
                        {
                            access_token: 'ANewToken',
                            token_type: 'Bearer',
                            refresh_token: 'ANewRefreshToken',
                            expires_in: 3600,
                        },
                        { status: 200 },
                    )
                }),
            )

            const tokenResponse = await refreshAuthToken(defaultRefreshRequest)

            expect(capturedBody).toEqual({
                client_id: 'SomeId',
                client_secret: 'ASecret',
                refresh_token: 'ARefreshToken',
                grant_type: 'refresh_token',
            })
            expect(tokenResponse).toEqual({
                accessToken: 'ANewToken',
                tokenType: 'Bearer',
                refreshToken: 'ANewRefreshToken',
                expiresIn: 3600,
            })
        })

        test('uses custom base URL when provided', async () => {
            server.use(
                http.post('https://staging.todoist.com/oauth/access_token', () => {
                    return HttpResponse.json(
                        { access_token: 'ANewToken', token_type: 'Bearer' },
                        { status: 200 },
                    )
                }),
            )

            const tokenResponse = await refreshAuthToken(defaultRefreshRequest, {
                baseUrl: 'https://staging.todoist.com',
            })

            expect(tokenResponse.accessToken).toEqual('ANewToken')
        })

        test('omits client_secret for public clients', async () => {
            let capturedBody: unknown = null

            server.use(
                http.post('https://todoist.com/oauth/access_token', async ({ request }) => {
                    capturedBody = await request.json()
                    return HttpResponse.json(
                        { access_token: 'ANewToken', token_type: 'Bearer' },
                        { status: 200 },
                    )
                }),
            )

            await refreshAuthToken({ clientId: 'SomeId', refreshToken: 'ARefreshToken' })

            expect(capturedBody).toEqual({
                client_id: 'SomeId',
                refresh_token: 'ARefreshToken',
                grant_type: 'refresh_token',
            })
        })

        test('throws error if non 200 response', async () => {
            const failureStatus = 400
            server.use(
                http.post('https://todoist.com/oauth/access_token', () => {
                    return HttpResponse.json(undefined, { status: failureStatus })
                }),
            )

            expect.assertions(2)

            try {
                await refreshAuthToken(defaultRefreshRequest)
            } catch (e: unknown) {
                assertInstance(e, TodoistRequestError)
                expect(e.message).toEqual('Request failed with status 400')
                expect(e.httpStatusCode).toEqual(failureStatus)
            }
        })

        test('throws error if token not present in response', async () => {
            server.use(
                http.post('https://todoist.com/oauth/access_token', () => {
                    // A body without the access token can still hold the refresh token,
                    // so it isn't kept on the error.
                    return HttpResponse.json({ refresh_token: 'ARefreshToken' }, { status: 200 })
                }),
            )

            const error = await refreshAuthToken(defaultRefreshRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual('The token response carried no access token')
            expect(error.responseData).toBeUndefined()
        })
    })

    describe('revokeToken', () => {
        const revokeTokenRequest = {
            clientId: 'SomeId',
            clientSecret: 'ASecret',
            token: 'AToken',
        }

        test('calls request with RFC 7009 compliant parameters', async () => {
            let capturedHeaders: Record<string, string> = {}
            let capturedBody: unknown = null

            server.use(
                http.post(`${getSyncBaseUri()}revoke`, async ({ request }) => {
                    // Capture headers
                    const headers: Record<string, string> = {}
                    request.headers.forEach((value, key) => {
                        headers[key] = value
                    })
                    capturedHeaders = headers

                    // Capture body
                    capturedBody = await request.json()

                    return HttpResponse.json(undefined, { status: 200 })
                }),
            )

            const isSuccess = await revokeToken(revokeTokenRequest)

            // Verify request body contains only token and token_type_hint
            expect(capturedBody).toEqual({
                token: 'AToken',
                token_type_hint: 'access_token',
            })

            // Verify Basic Auth header is present
            expect(capturedHeaders).toBeDefined()
            expect(capturedHeaders.authorization).toMatch(/^Basic /)

            // Verify Basic Auth is correctly encoded (base64 of "SomeId:ASecret")
            const expectedAuth = Buffer.from('SomeId:ASecret').toString('base64')
            expect(capturedHeaders.authorization).toEqual(`Basic ${expectedAuth}`)

            expect(isSuccess).toEqual(true)
        })

        test('rejects when the server refuses the revocation', async () => {
            server.use(
                http.post(`${getSyncBaseUri()}revoke`, () => {
                    return HttpResponse.json({ error: 'invalid_client' }, { status: 401 })
                }),
            )

            const error = await revokeToken(revokeTokenRequest).catch((e: unknown) => e)

            assertInstance(error, TodoistRequestError)
            expect(error.message).toEqual('invalid_client')
            expect(error.httpStatusCode).toEqual(401)
        })

        test('returns true when revocation succeeds', async () => {
            server.use(
                http.post(`${getSyncBaseUri()}revoke`, () => {
                    return HttpResponse.json(undefined, { status: 200 })
                }),
            )

            const result = await revokeToken(revokeTokenRequest)

            expect(result).toBe(true)
        })
    })

    describe('registerClient', () => {
        const defaultRegistrationRequest = {
            redirectUris: ['https://example.com/callback'],
            clientName: 'Test App',
            scope: ['data:read_write', 'task:add'] as const,
        }

        const successfulRegistrationResponse = {
            client_id: 'tdd_abc123',
            client_secret: 'secret123',
            client_name: 'Test App',
            redirect_uris: ['https://example.com/callback'],
            scope: 'data:read_write task:add',
            grant_types: ['authorization_code'],
            response_types: ['code'],
            token_endpoint_auth_method: 'client_secret_post',
            client_id_issued_at: 1704067200,
            client_secret_expires_at: 0,
        }

        test('returns values from successful registration', async () => {
            server.use(
                http.post(`${getAuthBaseUri()}register`, async ({ request }) => {
                    await captureRequest(request)
                    return HttpResponse.json(successfulRegistrationResponse, { status: 200 })
                }),
            )

            const result = await registerClient(defaultRegistrationRequest)

            expect(getLastRequest()).toMatchObject({
                method: 'POST',
                url: 'https://todoist.com/oauth/register',
                body: {
                    redirect_uris: ['https://example.com/callback'],
                    client_name: 'Test App',
                    scope: 'data:read_write task:add',
                },
            })
            expect(Object.keys(getLastRequest().body as object).sort()).toEqual([
                'client_name',
                'redirect_uris',
                'scope',
            ])

            expect(result).toEqual({
                clientId: 'tdd_abc123',
                clientSecret: 'secret123',
                clientName: 'Test App',
                redirectUris: ['https://example.com/callback'],
                scope: ['data:read_write', 'task:add'],
                grantTypes: ['authorization_code'],
                responseTypes: ['code'],
                tokenEndpointAuthMethod: 'client_secret_post',
                clientIdIssuedAt: new Date(1704067200 * 1000),
                clientSecretExpiresAt: null,
            })
        })

        test('throws error if non 200 response', async () => {
            server.use(
                http.post(`${getAuthBaseUri()}register`, () => {
                    return HttpResponse.json({ error: 'invalid_client_metadata' }, { status: 400 })
                }),
            )

            expect.assertions(3)

            try {
                await registerClient(defaultRegistrationRequest)
            } catch (e: unknown) {
                assertInstance(e, TodoistRequestError)
                expect(e.message).toEqual('invalid_client_metadata')
                expect(e.httpStatusCode).toEqual(400)
                expect(e.responseData).toEqual({ error: 'invalid_client_metadata' })
            }
        })

        test('throws error if clientId not present in response', async () => {
            server.use(
                http.post(`${getAuthBaseUri()}register`, () => {
                    return HttpResponse.json(
                        { ...successfulRegistrationResponse, client_id: undefined },
                        { status: 200 },
                    )
                }),
            )

            expect.assertions(2)

            try {
                await registerClient(defaultRegistrationRequest)
            } catch (e: unknown) {
                assertInstance(e, TodoistRequestError)
                expect(e.message).toEqual('The registration response carried no client_id')
                // The body can hold a client secret, so it isn't kept on the error.
                expect(e.responseData).toBeUndefined()
            }
        })

        test('works with custom baseUrl', async () => {
            server.use(
                http.post('https://staging.todoist.com/oauth/register', () => {
                    return HttpResponse.json(successfulRegistrationResponse, { status: 200 })
                }),
            )

            const result = await registerClient(defaultRegistrationRequest, {
                baseUrl: 'https://staging.todoist.com',
            })

            expect(result.clientId).toEqual('tdd_abc123')
        })

        test('accepts 201 Created response per RFC 7591', async () => {
            server.use(
                http.post(`${getAuthBaseUri()}register`, () => {
                    return HttpResponse.json(successfulRegistrationResponse, { status: 201 })
                }),
            )

            const result = await registerClient(defaultRegistrationRequest)

            expect(result.clientId).toEqual('tdd_abc123')
        })
    })

    describe('migratePersonalToken', () => {
        const migrateArgs = {
            clientId: 'test-client-id',
            clientSecret: 'test-client-secret',
            personalToken: 'personal-api-token',
            scope: ['data:read_write', 'data:delete'] as const,
        }

        test('returns new OAuth token on success', async () => {
            const mockResponse = {
                access_token: 'new-oauth-token',
                token_type: 'Bearer',
                expires_in: 3600,
            }
            server.use(
                http.post(`${getSyncBaseUri()}access_tokens/migrate_personal_token`, () => {
                    return HttpResponse.json(mockResponse, { status: 200 })
                }),
            )

            const result = await migratePersonalToken(migrateArgs)

            expect(result).toMatchObject({
                accessToken: 'new-oauth-token',
                tokenType: 'Bearer',
                expiresIn: 3600,
            })
        })

        test('throws TodoistRequestError on failure', async () => {
            server.use(
                http.post(`${getSyncBaseUri()}access_tokens/migrate_personal_token`, () => {
                    return HttpResponse.json({ error: 'invalid_token' }, { status: 400 })
                }),
            )

            await expect(migratePersonalToken(migrateArgs)).rejects.toThrow(
                'Personal token migration failed.',
            )
        })
    })
})
