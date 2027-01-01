
import context from '../../src/context';
import MashroomVHostPathMapperMiddleware from '../../src/middleware/MashroomVHostPathMapperMiddleware';

describe('MashroomVHostPathMapperMiddleware', () => {

    const loggerFactory: any = () => console;
    const pluginContext = {
        loggerFactory,
    };

    it('does nothing if no vhosts defined', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {};
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'localhost',
            headers: {},
            pluginContext,
        };
        const res: any = {};
        const next = jest.fn();

        middleware(req, res, next);

        expect(next.mock.calls.length).toBe(1);
    });

    it('maps the path if a vhost definition exists', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/foo?x=2',
            headers: {},
            pluginContext,
        };
        const res: any = {
            location: jest.fn(),
        };
        const next = jest.fn();

        middleware(req, res, next);

        expect(req.url).toBe('/portal/web/foo?x=2');
        expect(next.mock.calls.length).toBe(1);
    });

    it('maps redirects if a vhost definitions exists', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/bar?y=1',
            headers: {},
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };
        const next = jest.fn();

        middleware(req, res, next);

        res.location('/portal/web/x/foo?x=4');

        expect(location.mock.calls.length).toBe(1);
        expect(location.mock.calls[0][0]).toBe('/x/foo?x=4');
    });

    it('maps redirects to / if the location is the root path', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/bar?y=1',
            headers: {},
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };
        const next = jest.fn();

        middleware(req, res, next);

        res.location('/portal/web');

        expect(location.mock.calls.length).toBe(1);
        expect(location.mock.calls[0][0]).toBe('/');
    });

    it('maps redirects if a frontendBasePath exists', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                frontendBasePath: '/base',
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/bar?y=1',
            headers: {},
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };
        const next = jest.fn();

        middleware(req, res, next);

        res.location('/y/foo?x=4');

        expect(location.mock.calls.length).toBe(1);
        expect(location.mock.calls[0][0]).toBe('/base/y/foo?x=4');
    });

    it('just keeps redirects to external sites', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                frontendBasePath: '/base',
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/bar?y=1',
            headers: {},
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };
        const next = jest.fn();

        middleware(req, res, next);

        res.location('http://other-componany.com/y/foo?x=4');

        expect(location.mock.calls.length).toBe(1);
        expect(location.mock.calls[0][0]).toBe('http://other-componany.com/y/foo?x=4');
    });

    it('replaces absolute redirect urls for the same host with relative ones', () => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                frontendBasePath: '/base',
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const middleware = new MashroomVHostPathMapperMiddleware().middleware();

        const req: any = {
            hostname: 'my-company.com',
            url: '/bar?y=1',
            headers: {
                'x-forwarded-proto': 'https',
            },
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };
        const next = jest.fn();

        middleware(req, res, next);

        res.location('http://my-company.com/y/foo?x=4');

        expect(location.mock.calls.length).toBe(1);
        expect(location.mock.calls[0][0]).toBe('/base/y/foo?x=4');
    });

    it.each([
        ['/portal/web//example.com', '/example.com'],
        ['/portal/web/\\example.com', '/example.com'],
        ['/portal/webhttp:example.com', '/http:example.com'],
    ])('does not map the redirect %j to a different host', (redirectUrl, expectedLocation) => {
        context.considerHttpHeaders = [];
        context.vhostDefinitions = {
            'my-company.com': {
                mapping: {
                    '/': '/portal/web'
                }
            }
        };
        const req: any = {
            hostname: 'my-company.com',
            url: '/login',
            headers: {},
            pluginContext,
        };
        const location = jest.fn();
        const res: any = {
            location,
        };

        new MashroomVHostPathMapperMiddleware().middleware()(req, res, jest.fn());
        res.location(redirectUrl);

        expect(location).toHaveBeenCalledWith(expectedLocation);
    });

});
