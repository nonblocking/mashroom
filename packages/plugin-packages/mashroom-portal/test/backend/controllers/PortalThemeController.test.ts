
import {mkdtemp, mkdir, rm, writeFile} from 'fs/promises';
import http from 'http';
import {tmpdir} from 'os';
import {join} from 'path';
import express from 'express';
import PortalThemeController from '../../../src/backend/controllers/PortalThemeController';

import type {IncomingHttpHeaders, Server} from 'http';
import type {AddressInfo} from 'net';

// Uses a real server, because res.sendFile() reports errors asynchronously
describe('PortalThemeController', () => {

    let tempDir: string;
    let server: Server;
    const logger: any = {debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn()};

    // Deliberately not using fetch() here because it resolves dot segments
    const request = (path: string, headers = {}) => new Promise<{ status: number | undefined, headers: IncomingHttpHeaders, body: string }>((resolve, reject) => {
        http.get({host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, headers}, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body}));
        }).on('error', reject);
    });

    beforeAll(async () => {
        tempDir = await mkdtemp(join(tmpdir(), 'mashroom-portal-theme-test-'));
        await mkdir(join(tempDir, 'public', 'folder'), {recursive: true});
        await writeFile(join(tempDir, 'public', 'style.css'), 'style');
        await writeFile(join(tempDir, 'secret.txt'), 'secret');

        const pluginRegistry: any = {
            themes: [{name: 'Theme', resourcesRootPath: join(tempDir, 'public')}],
        };
        const cacheControl = {
            addCacheControlHeader: (policy: string, req: any, res: any) => res.set('Cache-Control', 'public, max-age=100'),
            removeCacheControlHeader: (res: any) => res.removeHeader('Cache-Control'),
        };
        const controller = new PortalThemeController(pluginRegistry);

        const app = express();
        app.use((req: any, res, next) => {
            req.pluginContext = {loggerFactory: () => logger, services: {browserCache: {cacheControl}}};
            next();
        });
        app.get('/:themeName/*"resourcePath"', controller.getPortalThemeResource.bind(controller));
        server = http.createServer(app);
        await new Promise<void>((resolve) => {
            server.listen(0, '127.0.0.1', () => resolve());
        });
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterAll(async () => {
        await new Promise<void>((resolve) => {
            server.close(() => resolve());
            server.closeAllConnections();
        });
        await rm(tempDir, {recursive: true});
    });

    it('delivers a theme resource', async () => {
        const {status, headers, body} = await request('/Theme/style.css');

        expect(status).toBe(200);
        expect(body).toBe('style');
        expect(headers['cache-control']).toBe('public, max-age=100');
        expect(logger.error).not.toHaveBeenCalled();
    });

    it('returns 404 if the theme does not exist', async () => {
        expect((await request('/Unknown/style.css')).status).toBe(404);
    });

    it.each([
        '/Theme/../secret.txt',
        '/Theme/%2e%2e/secret.txt',
        '/Theme/..%2fsecret.txt',
        '/Theme/folder%2f..%2f..%2fsecret.txt',
        '/Theme/..%5csecret.txt',
    ])('rejects and logs paths with dot segments: %s', async (path) => {
        const {status, headers, body} = await request(path);

        expect(status).toBe(404);
        expect(body).not.toContain('secret');
        expect(headers['cache-control']).toBeUndefined();
        expect(logger.error).toHaveBeenCalledTimes(1);
        expect(logger.error.mock.calls[0][0]).toContain('dot segments');
    });

    it.each([
        ['missing file', '/Theme/missing.css', {}, 404],
        ['folder', '/Theme/folder', {}, 404],
        ['invalid range', '/Theme/style.css', {Range: 'bytes=100-200'}, 416],
    ])('logs the error and does not cache the response: %s', async (_, path, requestHeaders, expectedStatus) => {
        const {status, headers} = await request(path, requestHeaders);

        expect(status).toBe(expectedStatus);
        expect(headers['cache-control']).toBeUndefined();
        expect(logger.error).toHaveBeenCalledTimes(1);
        expect(logger.error.mock.calls[0][0]).toContain('Cannot load theme resource');
    });
});
