import {loggingUtils} from '@mashroom/mashroom-utils';
import PortalSiteController from '../../../src/backend/controllers/PortalSiteController';

describe('PortalSiteController', () => {

    const getPageTree = async (sitePermitted: boolean) => {
        const req: any = {
            params: {sitePath: 'web', siteId: 'site1'},
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                services: {
                    portal: {service: {getSite: async () => ({siteId: 'site1', pages: [{pageId: 'page1', title: 'Page 1', friendlyUrl: '/'}]})}},
                    security: {service: {getUser: () => null, checkResourcePermission: async (req: any, type: string) => type !== 'Site' || sitePermitted}},
                    i18n: {service: {translate: (req: any, str: string) => str}},
                },
            },
        };
        const res: any = {json: jest.fn(), sendStatus: jest.fn()};
        await new PortalSiteController().getPageTree(req, res);
        return res;
    };

    it('returns the page tree', async () => {
        const res = await getPageTree(true);

        expect(res.json.mock.calls[0][0]).toMatchObject([{pageId: 'page1', title: 'Page 1', friendlyUrl: '/'}]);
    });

    it('does not return the page tree if the site is not permitted', async () => {
        const res = await getPageTree(false);

        expect(res.sendStatus).toHaveBeenCalledWith(403);
        expect(res.json).not.toHaveBeenCalled();
    });
});
