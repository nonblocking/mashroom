import {mkdtemp, mkdir, rm, writeFile} from 'fs/promises';
import http from 'http';
import {tmpdir} from 'os';
import {join} from 'path';
import express from 'express';
import {loggingUtils} from '@mashroom/mashroom-utils';
import {setPortalPluginConfig} from '../../src/backend/context/global-portal-context';
import setupWebapp from '../../src/backend/setup-webapp';

import type {Server} from 'http';
import type {AddressInfo} from 'net';

const listen = (server: Server) => new Promise<number>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
});
const close = (server: Server) => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
});

// Uses the real routes, because the path parameters are decoded by Express
describe('path traversal', () => {

    let tempDir: string;
    let remoteServer: Server;
    let portalServer: Server;
    let portalPort: number;
    let remoteRequests: Array<string | undefined>;
    const forward = jest.fn();

    // Deliberately not using fetch() here because it resolves dot segments
    const request = (path: string) => new Promise<{ status: number | undefined, body: string }>((resolve, reject) => {
        http.get({host: '127.0.0.1', port: portalPort, path: `/portal/web/___${path}`}, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve({status: res.statusCode, body}));
        }).on('error', reject);
    });

    beforeAll(async () => {
        tempDir = await mkdtemp(join(tmpdir(), 'mashroom-portal-test-'));
        await mkdir(join(tempDir, 'dist', 'sub folder'), {recursive: true});
        await writeFile(join(tempDir, 'dist', 'app.js'), 'app');
        await writeFile(join(tempDir, 'dist', 'app.abc.js'), 'chunk');
        await writeFile(join(tempDir, 'dist', 'sub folder', 'ä#1%.js'), 'special');
        await writeFile(join(tempDir, 'secret.js'), 'secret');

        remoteServer = http.createServer((req, res) => {
            remoteRequests.push(req.url);
            res.end('remote');
        });
        const remoteUrl = `http://127.0.0.1:${await listen(remoteServer)}`;

        setPortalPluginConfig({
            path: '/portal',
            resourceFetchConfig: {fetchTimeoutMs: 3000},
            defaultProxyConfig: {},
        } as any);

        const pluginRegistry: any = {
            portalApps: [
                {
                    name: 'Local',
                    resourcesRootUrl: `file://${tempDir}/dist`,
                    resources: {js: ['app.js']},
                    sharedResources: {js: ['app.js']},
                    proxies: {api: {targetUri: 'http://backend/api/public'}},
                },
                {
                    name: 'Remote',
                    resourcesRootUrl: `${remoteUrl}/static`,
                    resources: {js: ['app.js']},
                    proxies: {api: {targetUri: `${remoteUrl}/static/api`, restrictToRoles: ['Role1']}},
                },
                {
                    name: 'Same Root',
                    resourcesRootUrl: remoteUrl,
                    resources: {js: ['ui/app.js']},
                    proxies: {root: {targetUri: `${remoteUrl}/`}, ui: {targetUri: `${remoteUrl}/ui`}, api: {targetUri: `${remoteUrl}/api`}},
                },
            ],
            themes: [{name: 'Theme', resourcesRootPath: join(tempDir, 'dist')}],
            layouts: [],
            portalPageEnhancements: [],
            portalAppEnhancements: [],
        };
        const pluginContext: any = {
            loggerFactory: loggingUtils.dummyLoggerFactory,
            serverInfo: {devMode: false},
            services: {
                security: {service: {getUser: () => null, isAdmin: () => false, checkResourcePermission: async () => true}},
                portal: {service: {findSiteByPath: async () => ({siteId: 'web'})}},
                proxy: {service: {forward}},
            },
        };

        const app = express();
        app.use((req: any, res, next) => {
            req.pluginContext = pluginContext;
            next();
        });
        app.use('/portal', setupWebapp(pluginRegistry));
        portalServer = http.createServer(app);
        portalPort = await listen(portalServer);
    });

    beforeEach(() => {
        remoteRequests = [];
        forward.mockReset();
        forward.mockImplementation(async (req, res) => {
            res.end('forwarded');
        });
    });

    afterAll(async () => {
        await close(portalServer);
        await close(remoteServer);
        await rm(tempDir, {recursive: true});
    });

    it.each([
        ['/apps/Local/app.js', 'app'],
        ['/apps/Local/sub%20folder/%C3%A4%231%25.js', 'special'],
        ['/apps/Local/sub%20folder%2F%C3%A4%231%25.js', 'special'],
        ['/apps/___shared___/js/app.js', 'app'],
        ['/apps/___shared___/js/app.abc.js', 'chunk'],
    ])('delivers local resource %s', async (path, content) => {
        expect(await request(path)).toEqual({status: 200, body: content});
    });

    it.each([
        '/apps/Local/../secret.js',
        '/apps/Local/%2e%2e/secret.js',
        '/apps/Local/..%2fsecret.js',
        '/apps/Local/sub%20folder%2F..%2F..%2Fsecret.js',
        '/apps/Local/..%5Csecret.js',
        '/apps/Local/.%09.%2Fsecret.js',
        '/apps/Local/%252e%252e%252fsecret.js',
        '/apps/___shared___/js/..%2fsecret.js',
        '/theme/Theme/..%2fsecret.js',
    ])('does not deliver files outside of the resource folder: %s', async (path) => {
        const {status, body} = await request(path);

        expect([403, 404]).toContain(status);
        expect(body).not.toContain('secret');
    });

    it.each([
        ['/apps/Remote/app.js', '/static/app.js'],
        ['/apps/Remote/a%3Fb%23c.js', '/static/a%3Fb%23c.js'],
        ['/apps/Remote/api-docs/index', '/static/api-docs/index'],
        ['/apps/Same%20Root/ui/app.js', '/ui/app.js'],
        ['/apps/Same%20Root/ui/chunk.123.js', '/ui/chunk.123.js'],
        ['/apps/Same%20Root/assets/messages.json', '/assets/messages.json'],
    ])('delivers remote resource %s', async (path, remotePath) => {
        expect((await request(path)).status).toBe(200);
        expect(remoteRequests).toEqual([remotePath]);
    });

    it.each([
        ['/apps/Remote/..%2fadmin.js', 404],
        ['/apps/Remote/foo%2f..%2fapi/x', 404],
        ['/apps/Remote/..;x/admin.js', 404],
        ['/apps/Remote/api', 401],
        ['/apps/Remote/api/x', 401],
        ['/apps/Remote/api/x%3Fa=.js', 401],
        ['/apps/Remote/api/x%23.js', 401],
        ['/apps/Remote/api/report.json', 401],
        ['/apps/Remote/api;x/report.json', 401],
        ['/apps/Remote/%2Fapi/report.json', 401],
        ['/apps/Remote/API/report.json', 401],
        ['/apps/Same%20Root/foo', 401],
        ['/apps/Same%20Root/foo;.js', 401],
        ['/apps/Same%20Root/ui/foo', 401],
        ['/apps/Same%20Root/api/report.json', 401],
    ])('does not allow to access APIs via resource %s', async (path, expectedStatus) => {
        expect((await request(path)).status).toBe(expectedStatus);
        expect(remoteRequests).toEqual([]);
    });

    it.each([
        ['/proxy/Local/api/foo/bar', 'http://backend/api/public/foo/bar'],
        ['/proxy/Local/api/foo%2Fb%C3%A4r/a%20b', 'http://backend/api/public/foo/bär/a b'],
        ['/proxy/Local/api/a..b/.../.foo?path=../x', 'http://backend/api/public/a..b/.../.foo'],
    ])('forwards proxy request %s', async (path, targetUri) => {
        expect((await request(path)).status).toBe(200);
        expect(forward.mock.calls[0][2]).toBe(targetUri);
    });

    it.each([
        '/proxy/Local/api/../admin',
        '/proxy/Local/api/%2e%2e/admin',
        '/proxy/Local/api/..%2f..%2fadmin',
        '/proxy/Local/api/foo%2f..%2f..%2fadmin',
        '/proxy/Local/api/..%5cadmin',
        '/proxy/Local/api/..;x/admin',
    ])('does not forward proxy requests outside of the target: %s', async (path) => {
        expect((await request(path)).status).toBe(400);
        expect(forward).not.toHaveBeenCalled();
    });
});
