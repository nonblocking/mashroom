import {toInlineScriptJson} from '../../../src/backend/utils/script-utils';

describe('script-utils', () => {

    it('escapes script tags without changing the value', () => {
        const value = {foo: '</script><!--<script>\'"\\'};

        const json = toInlineScriptJson(value);

        expect(json).not.toContain('<');
        expect(JSON.parse(json)).toEqual(value);
    });

    it('supports undefined and null', () => {
        expect(toInlineScriptJson(undefined)).toBe('undefined');
        expect(toInlineScriptJson(null)).toBe('null');
    });
});
