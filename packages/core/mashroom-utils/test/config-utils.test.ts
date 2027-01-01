
import {safeEvaluateStringTemplate, evaluateTemplatesInConfigObject} from '../src/config-utils';

describe('config-utils.safeEvaluateStringTemplate', () => {

    it('replaces environment variables', () => {
        const context = {
            env: {
                GREETING: 'Hello',
                USER_NAME1: 'John',
            },
        };

        expect(safeEvaluateStringTemplate('Hello ${env.USER_NAME1}!', context)).toBe('Hello John!');
        expect(safeEvaluateStringTemplate('${env.GREETING} ${env.USER_NAME1}${env.USER_NAME1}!', context)).toBe('Hello JohnJohn!');
    });

    it('does not interpret anything except the environment variables', () => {
        const context = {
            env: {
                FOO: '$& ${env.BAR}',
                BAR: 'secret',
            },
        };

        expect(safeEvaluateStringTemplate('`C:\\temp\\${env.FOO}`', context)).toBe('`C:\\temp\\$& ${env.BAR}`');
        expect(safeEvaluateStringTemplate('${env.BAR}`+globalThis["process"]["pid"]+`', context)).toBe('secret`+globalThis["process"]["pid"]+`');
    });

    it('does not resolve undefined variables and inherited properties', () => {
        expect(safeEvaluateStringTemplate('${env.FOO}', {env: {}})).toBe('undefined');
        expect(safeEvaluateStringTemplate('${env.constructor}', {env: {}})).toBe('undefined');
        expect(safeEvaluateStringTemplate('${env.__proto__}', {env: {}})).toBe('undefined');
        expect(safeEvaluateStringTemplate('${env.FOO}', {})).toBe('undefined');
    });

    it.each([
        '${true && process.exit()}',
        '${globalThis["process"]["exit"]()}',
        '${env.constructor.constructor("return process")()}',
        '${env["FOO"]}',
        '${env.FOO || "default"}',
        '${env.FOO.length}',
        '${ env.FOO }',
        '${env}',
        '${name}',
        '${}',
        '${env.FOO',
        '${`${env.FOO}`}',
        '${${env.FOO}env.FOO}',
        '$${env.FOO}{env.FOO}',
    ])('rejects the unsupported expression %s', (expression) => {
        const template = `Hello \${env.FOO}! ${expression}`;
        const context = {
            env: {
                FOO: 'foo',
            },
            name: 'John',
        };

        // Check multiple times to make sure the check is stateless
        for (let i = 0; i < 3; i++) {
            expect(() => safeEvaluateStringTemplate(template, context)).toThrow(`Template contains unsupported expressions, only \${env.NAME} is allowed: ${template}`);
        }
    });

    it('ignores no template strings', () => {
        const template = 'Hello Melissa!';
        expect(safeEvaluateStringTemplate(template, {})).toBe('Hello Melissa!');
    });

});

describe('config-utils.evaluateTemplatesInConfigObject', () => {

    it('evaluates templates recursively in a config object', () => {

        const config = {
            name: '${env.SERVER_NAME}',
            port: 5050,
            xPowerByHeader: 'Powered by ${env.SERVER_NAME}',
            serverRootFolder: '.',
            tmpFolder: '/temp',
            plugins: {
                'My Plugin': {
                    profile: '${env.NODE_ENV}-profile'
                }
            }
        };

        process.env.SERVER_NAME = 'MyServer';

        const logger: any = console;
        evaluateTemplatesInConfigObject(config, logger);

        expect(config).toEqual({
            name: 'MyServer',
            port: 5050,
            xPowerByHeader: 'Powered by MyServer',
            serverRootFolder: '.',
            tmpFolder: '/temp',
            plugins: {
                'My Plugin': {
                    profile: 'test-profile'
                }
            }
        });
    });

    it('keeps strings with unsupported expressions and logs an error', () => {
        const config = {
            foo: '${globalThis["process"]["pid"]}',
            bar: '${env.SERVER_NAME}',
        };

        process.env.SERVER_NAME = 'MyServer';

        const logger = {
            error: jest.fn(),
        };
        evaluateTemplatesInConfigObject(config, logger);

        expect(config).toEqual({
            foo: '${globalThis["process"]["pid"]}',
            bar: 'MyServer',
        });
        expect(logger.error).toHaveBeenCalledTimes(1);
    });

});
