
import {once} from 'events';
import express from 'express';
import {loggingUtils} from '@mashroom/mashroom-utils';
import webapp from '../src/js/webapp';

import type {Server} from 'http';
import type {AddressInfo} from 'net';

describe('login webapp', () => {

    let server: Server;
    let user: any;

    beforeAll(async () => {
        const app = express();
        app.use((req: any, res, next) => {
            req.session = {
                save: (cb: () => void) => cb(),
            };
            req.pluginContext = {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                services: {
                    security: {
                        service: {
                            getUser: () => user,
                            login: async () => ({success: true}),
                        },
                    },
                    i18n: {
                        service: {
                            getLanguage: () => 'en',
                        },
                    },
                },
            };
            next();
        });
        app.use('/login', webapp);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
    });

    afterAll(() => {
        server.close();
    });

    const getRedirectLocation = async (redirectUrl: string, method: 'GET' | 'POST') => {
        // The security providers encode the redirectUrl twice
        const query = `redirectUrl=${encodeURIComponent(encodeURIComponent(redirectUrl))}`;
        const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/login?${query}`, {
            method,
            redirect: 'manual',
            body: method === 'POST' ? new URLSearchParams({_username: 'john', _password: 'secret'}) : undefined,
        });
        expect(response.status).toBe(302);
        return response.headers.get('location');
    };

    describe.each(['GET', 'POST'] as const)('%s', (method) => {

        beforeEach(() => {
            // GET only redirects if the user is already authenticated
            user = method === 'GET' ? {username: 'john'} : null;
        });

        it('redirects to a local url', async () => {
            expect(await getRedirectLocation('/portal/web?foo=bar', method)).toBe('/portal/web?foo=bar');
        });

        it.each(['https://example.com', '//example.com', '/\\example.com', '/\t/example.com'])('does not redirect to %j', async (url) => {
            expect(await getRedirectLocation(url, method)).toBe('/');
        });

    });

});
