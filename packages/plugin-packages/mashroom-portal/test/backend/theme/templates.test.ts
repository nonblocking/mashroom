import minimalTemplatePortal from '../../../src/backend/theme/minimal-template-portal';
import defaultTemplateAppWrapper from '../../../src/backend/theme/default-template-app-wrapper';
import defaultTemplateAppError from '../../../src/backend/theme/default-template-app-error';

const evil = '"><script>alert(1)</script>$&';
const escaped = '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;$&amp;';

describe('fallback templates', () => {

    it('escapes the page data', () => {
        const model: any = {
            portalName: evil,
            siteBasePath: '/portal/web',
            site: {title: evil, pages: [{title: evil, friendlyUrl: `/${evil}`}]},
            page: {title: evil, description: evil, keywords: evil},
            csrfToken: 'token',
            portalResourcesHeader: '<script src="header.js"></script>',
            portalResourcesFooter: '<script src="footer.js"></script>',
            pageContent: '<div>content</div>',
        };

        const html = minimalTemplatePortal(model);

        expect(html).not.toContain(evil);
        expect(html).toContain(`<title>${escaped} - ${escaped} - ${escaped}</title>`);
        expect(html).toContain(`<meta name="description" content="${escaped}">`);
        expect(html).toContain(`href="/portal/web/${escaped}">${escaped}</a>`);
        // HTML created by the server must not be escaped
        expect(html).toContain(model.portalResourcesHeader);
        expect(html).toContain(model.portalResourcesFooter);
        expect(html).toContain(model.pageContent);
    });

    it('escapes the App data in the wrapper but not the server-side rendered HTML', () => {
        const html = defaultTemplateAppWrapper({
            appId: '1', pluginName: evil, safePluginName: evil, title: evil, appSSRHtml: '<b>ssr</b>', messages: () => '',
        });

        expect(html).not.toContain(evil);
        expect(html).toContain(`class="mashroom-portal-app-header-title">${escaped}</div>`);
        expect(html).toContain('<b>ssr</b>');
    });

    it('escapes the App data in the error message', () => {
        const model: any = {title: evil, messages: () => '<b>${name}</b> failed'};

        expect(defaultTemplateAppError(model)).toContain(`<span><b>${escaped}</b> failed</span>`);
        expect(defaultTemplateAppError({...model, errorMessage: evil})).toContain(`<span>${escaped}</span>`);
    });
});
