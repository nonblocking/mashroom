
import {loggingUtils} from '@mashroom/mashroom-utils';
import LdapClientImpl from '../src/LdapClientImpl';

const mockClients: Array<any> = [];
const mockBind = jest.fn();

jest.mock('ldapts', () => ({
    Client: class {
        isConnected = false;
        isBound = false;
        unbind = jest.fn(async () => {
            this.isConnected = false;
            this.isBound = false;
        });
        search = jest.fn(async () => ({searchEntries: []}));
        constructor() {
            mockClients.push(this);
        }
        async bind() {
            this.isConnected = true;
            await mockBind();
            this.isBound = true;
        }
    },
}));

describe('LdapClientImpl search client', () => {

    let ldapClient: LdapClientImpl;

    beforeEach(() => {
        mockClients.length = 0;
        mockBind.mockReset();
        ldapClient = new LdapClientImpl('ldap://localhost', 2000, 2000, 'ou=users', 'uid=mashroom', 'secret', null, loggingUtils.dummyLoggerFactory);
    });

    it('does not search and does not reuse the client if binding fails', async () => {
        mockBind.mockRejectedValueOnce(new Error('Invalid Credentials'));

        await expect(ldapClient.searchUser('(uid=john)')).rejects.toThrow('Invalid Credentials');
        expect(mockClients.length).toBe(1);
        expect(mockClients[0].search).not.toHaveBeenCalled();
        expect(mockClients[0].unbind).toHaveBeenCalled();

        expect(await ldapClient.searchUser('(uid=john)')).toEqual([]);
        expect(mockClients.length).toBe(2);
        expect(mockClients[1].search).toHaveBeenCalledTimes(1);
    });

    it('reuses the client as long as it is bound', async () => {
        await ldapClient.searchUser('(uid=john)');
        await ldapClient.searchGroups('(objectClass=group)');
        expect(mockClients.length).toBe(1);

        // Reconnected, but not authenticated
        mockClients[0].isBound = false;
        await ldapClient.searchUser('(uid=john)');
        expect(mockClients.length).toBe(2);
    });

});
