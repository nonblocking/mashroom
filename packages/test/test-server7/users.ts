import type {MashroomSecuritySimpleProviderUsers} from '@mashroom/mashroom-json-schemas/type-definitions';

const users: MashroomSecuritySimpleProviderUsers = {
    users: [
        {
            username: 'admin',
            displayName: 'Administrator',
            email: 'juergen.kofler@nonblocking.at',
            passwordHash: 'scrypt:16384:8:5:dfYhB61yeApWlEtTqiBqBg==:RycUPI6AbQig3nuugJyr5sKIUJxA5r5DseYeXlNyukw=',
            roles: [
                'Administrator'
            ]
        },
        {
            username: 'john',
            displayName: 'John Do',
            passwordHash: 'scrypt:16384:8:5:wm8V7+yo+qsLA7XghkKSTg==:jzgAjT3HcvH2YRzArV4B5EMEFOZ42EeLIrtwoLM1gLs=',
            roles: [
                'Role2', 'Role5'
            ],
            extraData: {
                'test': 1
            }
        }
    ]
};

export default users;
