
import {isWithinFolder} from '../../src/utils/path-utils';

describe('path-utils', () => {

    it.each([
        ['/x/plugins', '/x/plugins', true],
        ['/x/plugins', '/x/plugins/p/file.js', true],
        ['/x/plugins/', '/x/plugins/p', true],
        ['/x/plugins', '/x/plugins/..p', true],
        ['/x/plugins', '/x/plugins-prod/p', false],
        ['/x/plugins', '/x', false],
        ['/x/plugins', '/y/plugins/p', false],
    ])('checks if a path is within a folder: %s, %s', (folder, path, expected) => {
        expect(isWithinFolder(folder, path)).toBe(expected);
    });

});
