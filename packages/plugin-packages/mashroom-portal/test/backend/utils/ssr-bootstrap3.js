
var bootstrap = function bootstrap(portalAppSetup) {
    return Promise.resolve({
        html: '<p>server side rendered html</p>',
        injectHeadScript: 'window.server_side_state = { "foo": 2, "username": "</script><script>alert(\\"XSS!\\");</script>" }'
    });
};

exports.default = bootstrap;
