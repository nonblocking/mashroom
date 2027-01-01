
import {isHtmlRequest, isAjaxRequest, isStaticResourceRequest, isSameOriginRedirectUrl} from '../src/request-utils';

describe('request-utils.isHtmlRequest', () => {

    it('checks the accept header', () => {
        const req1: any = {
            method: 'GET',
            headers: {
            }
        };
        const req2: any = {
            method: 'GET',
            headers: {
                accept: 'text/html',
            },
        };

        expect(isHtmlRequest(req1)).toBeFalsy();
        expect(isHtmlRequest(req2)).toBeTruthy();
    });
});

describe('request-utils.isAjaxRequest', () => {

    it('checks the accept header', () => {
        const req1: any = {
            method: 'GET',
            headers: {
            }
        };
        const req2: any = {
            method: 'GET',
            headers: {
                accept: 'application/json',
            },
        };

        expect(isAjaxRequest(req1)).toBeFalsy();
        expect(isAjaxRequest(req2)).toBeTruthy();
    });
});

describe('request-utils.isStaticResourceRequest', () => {

    it('checks the extension', () => {
        const req1: any = {
            method: 'GET',
            path: '/foo/bar',
        };
        const req2: any = {
            method: 'GET',
            path: '/foo/bar.css',
        };
        const req3: any = {
            method: 'GET',
            path: '/foo/bar.woff2',
        };

        expect(isStaticResourceRequest(req1)).toBeFalsy();
        expect(isStaticResourceRequest(req2)).toBeTruthy();
        expect(isStaticResourceRequest(req3)).toBeTruthy();
    });
});

describe('request-utils.isSameOriginRedirectUrl', () => {

    it.each(['/', '/foo/bar?x=1#y', '/foo?url=https://example.com', '/foo//bar'])('accepts %j', (url) => {
        expect(isSameOriginRedirectUrl(url)).toBe(true);
    });

    it.each([
        '',
        'foo',
        'https://example.com',
        'javascript:alert(1)',
        '//example.com',
        '///example.com',
        '/\\example.com',
        '\\\\example.com',
        '/\t/example.com',
        '/\n\\example.com',
    ])('rejects %j', (url) => {
        expect(isSameOriginRedirectUrl(url)).toBe(false);
    });
});
