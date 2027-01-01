import deletePortalSite from '../../../src/tools/sites/delete-portal-site';

const deleteSiteMock = jest.fn();

const req: any = {
    host: 'localhost:1234',
    headers: {},
    pluginContext: {
        loggerFactory: () => console,
        services: {
            portal: {
                service: {
                    getSite: async (siteId: string) => siteId === '1' ? { siteId: '1', path: '/web', title: 'Default Site', pages: [] } : null,
                    deleteSite: deleteSiteMock,
                }
            },
        }
    },
};

describe('delete-portal-site', () => {

    beforeEach(() => {
        deleteSiteMock.mockClear();
    });

    it('deletes a site', async () => {
        const result = await deletePortalSite(req)({ siteId: '1' });

        expect(result.content).toEqual([{
            type: 'text',
            text: 'Site with ID "1" and all its pages deleted.',
        }]);
        expect(deleteSiteMock).toHaveBeenCalledTimes(1);
        expect(deleteSiteMock).toHaveBeenCalledWith(req, '1');
    });

    it('returns an error if the site does not exist', async () => {
        const result = await deletePortalSite(req)({ siteId: 'unknown' });

        expect(result.content).toEqual([{
            type: 'text',
            text: 'Error: No site with ID "unknown" found.',
        }]);
        expect(deleteSiteMock).not.toHaveBeenCalled();
    });
});
