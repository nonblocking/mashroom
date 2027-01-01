
import {loggingUtils} from '@mashroom/mashroom-utils';
import PortalLogController from '../../../src/backend/controllers/PortalLogController';

describe('PortalLogController', () => {

    it('determines the source Portal App correctly', async () => {

        let errorMessage = null;
        let context = {};
        const logger: any = {
            error: (...args: any) => errorMessage = args.join(' '),
            addContext: (c: any) => {
                context = {
                    ...context,
                    ...c
                };
                return logger;
            }
        };

        const req: any = {
            pluginContext: {
                loggerFactory: (category: string) => category === 'mashroom.portal.client' ? logger : loggingUtils.dummyLoggerFactory(),
                services: {
                    security: {
                        service: {
                            getUser() {
                                return {
                                    username: 'admin',
                                    roles: ['Administrator'],
                                };
                            },
                            checkResourcePermission: async () => true,
                        }
                    },
                    portal: {
                        service: {
                            findSiteByPath: async () => ({siteId: 'web'}),
                        }
                    }
                }
            },
            params: {
                sitePath: 'web',
            },
            connection: {
                remoteAddress: '127.0.0.1'
            },
            headers: {
                'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/73.0.3683.103 Safari/537.36'
            },
            body: [{
                level: 'error',
                message: 'This is the error message',
                path: '/test',
                portalAppName: 'App2'
            }]
        };

        const res: any = {
            end: () => { /* nothing to do */ },
        };

        const pluginRegistry: any = {
            portalApps: [
                {name: 'App1', version: '1.0.1'},
                {name: 'App2', version: '2.2.4', remoteApp: true, packageUrl: new URL('http://my-remote-app.at:5050/test')},
            ]
        };

        const controller = new PortalLogController(pluginRegistry);
        await controller.log(req, res);

        expect(errorMessage).toBe('This is the error message [Path: /test] [App: App2 v2.2.4]');
        expect(context).toEqual({
            portalAppName: 'App2',
            portalAppVersion: '2.2.4',
            portalPath: '/test',
            portalAppHost: 'my-remote-app.at:5050',
        });
    });

    const sendLogMessages = async (body: any, permitted = true) => {
        const entries: Array<{level: string, text: string}> = [];
        const contexts: Array<any> = [];
        const log = (level: string) => (...args: any) => entries.push({level, text: args.join(' ')});
        const logger: any = {
            debug: log('debug'),
            info: log('info'),
            warn: log('warn'),
            error: log('error'),
            addContext: (c: any) => contexts.push(c),
        };
        const req: any = {
            pluginContext: {
                loggerFactory: (category: string) => category === 'mashroom.portal.client' ? logger : loggingUtils.dummyLoggerFactory(),
                services: {
                    security: {service: {checkResourcePermission: async () => permitted}},
                    portal: {service: {findSiteByPath: async () => ({siteId: 'web'})}},
                },
            },
            params: {sitePath: 'web'},
            body,
        };
        const res: any = {end: jest.fn(), sendStatus: jest.fn()};
        await new PortalLogController({portalApps: []} as any).log(req, res);
        return {entries, contexts, res};
    };

    it('rejects messages if the site is not permitted', async () => {
        const {entries, res} = await sendLogMessages([{level: 'error', message: 'foo', path: '/test'}], false);

        expect(res.sendStatus).toHaveBeenCalledWith(403);
        expect(entries.some(({text}) => text.includes('foo'))).toBe(false);
    });

    it('escapes line breaks and control characters', async () => {
        const {entries, contexts} = await sendLogMessages([{level: 'info', message: 'a\r\n[ERROR] fake\u001b[31m\u2028\tä', path: '/x\ny'}]);

        expect(entries).toEqual([{level: 'info', text: 'a\\r\\n[ERROR] fake\\u001b[31m\\u2028\\tä [Path: /x\\ny]'}]);
        expect(contexts).toEqual([{portalPath: '/x\\ny'}]);
    });

    it('ignores invalid messages', async () => {
        const {entries, res} = await sendLogMessages([null, 'foo', {level: 'error', message: {a: 1}, path: '/'}, {level: 'error', message: 'x'}, {level: 'error', message: 'valid', path: '/'}]);

        expect(entries.map(({level}) => level)).toEqual(['warn', 'error']);
        expect(entries[1].text).toBe('valid [Path: /]');
        expect(res.end).toHaveBeenCalled();
    });

    it('limits the number and length of the messages', async () => {
        const {entries} = await sendLogMessages(Array.from({length: 150}, () => ({level: 'error', message: 'x'.repeat(20000), path: '/'})));

        const errors = entries.filter(({level}) => level === 'error');
        expect(errors.length).toBe(100);
        expect(errors[0].text.length).toBeLessThan(10100);
    });

});
