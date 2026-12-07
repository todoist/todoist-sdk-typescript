import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { brotliCompressSync, deflateSync, gzipSync, zstdCompressSync } from 'node:zlib'
import { closeDefaultTransports } from '@todoist/sdk-core'
import { useRealTransport } from '../test-utils/transport-seam'
import { request } from './http-client'

// Exercise the real transport, sdk-core's default fetch (undici's own `fetch`
// on Node), against a real local server. The rest of the suite sends requests
// through the global `fetch`, which decodes compressed bodies itself, so only
// this file shows what the SDK does with them in production. msw doesn't see
// undici's own `fetch`, so the requests reach the server.
useRealTransport()

const PAYLOAD = {
    results: Array.from({ length: 200 }, (_, index) => ({
        task_id: `task-${index}`,
        content: `Task number ${index}, padded out so the body spans more than one chunk`,
    })),
}

const ENCODERS = {
    gzip: gzipSync,
    deflate: deflateSync,
    br: brotliCompressSync,
    zstd: zstdCompressSync,
} as const

let httpServer: Server
let baseUri: string
// How many connections the server has accepted, to tell a reused connection from a new one.
let connections = 0
// Resolves once every connection the server accepted so far has closed.
const openConnections = new Set<Promise<void>>()

beforeAll(async () => {
    httpServer = await new Promise<Server>((resolve) => {
        const s = createServer((req, res) => {
            const url = new URL(req.url ?? '/', 'http://localhost')
            const encoding = url.searchParams.get('encoding') as keyof typeof ENCODERS | null

            if (url.pathname === '/empty') {
                // A 200 that names an encoding but has no body, as some proxies send.
                res.writeHead(200, { 'content-encoding': 'gzip' })
                res.end()
                return
            }

            const body = Buffer.from(JSON.stringify(PAYLOAD))
            const encoded = encoding ? ENCODERS[encoding](body) : body
            res.writeHead(200, {
                'content-type': 'application/json',
                'content-length': String(encoded.length),
                ...(encoding ? { 'content-encoding': encoding } : {}),
            })
            res.end(encoded)
        })
        s.on('connection', (socket) => {
            connections++
            const closed = new Promise<void>((resolve) => {
                socket.once('close', () => {
                    openConnections.delete(closed)
                    resolve()
                })
            })
            openConnections.add(closed)
        })
        s.listen(0, '127.0.0.1', () => resolve(s))
    })
    baseUri = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}/`
})

afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()))
})

function getTasks() {
    return request<{ results: { taskId: string }[] }>({
        httpMethod: 'GET',
        baseUri,
        relativePath: 'tasks',
    })
}

describe('the real transport', () => {
    it.each(Object.keys(ENCODERS))(
        'decodes a %s body and camel-cases its keys',
        async (encoding) => {
            const response = await request<{ results: { taskId: string }[] }>({
                httpMethod: 'GET',
                baseUri,
                relativePath: 'tasks',
                payload: { encoding },
                customHeaders: { 'accept-encoding': encoding },
            })

            expect(response.status).toBe(200)
            expect(response.data.results).toHaveLength(200)
            expect(response.data.results[199].taskId).toBe('task-199')
        },
    )

    it('reads an empty body that names an encoding as no data', async () => {
        const response = await request({ httpMethod: 'GET', baseUri, relativePath: 'empty' })

        expect(response.status).toBe(200)
        expect(response.data).toBeUndefined()
    })

    it('sends nothing through the global fetch', async () => {
        const globalFetch = vi.spyOn(globalThis, 'fetch')

        await getTasks()

        expect(globalFetch).not.toHaveBeenCalled()
    })

    it('closes each connection once its request is done', async () => {
        await getTasks()
        const opened = connections

        // The 1ms keep-alive closes an idle connection straight away, so a
        // short-lived process can exit without waiting on it.
        await Promise.all(openConnections)
        await getTasks()

        expect(connections).toBe(opened + 1)
        await closeDefaultTransports()
    })
})
