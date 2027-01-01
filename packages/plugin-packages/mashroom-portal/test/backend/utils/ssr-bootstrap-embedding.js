
exports.default = () => Promise.resolve({
    html: '<div id="embedded-app-host"></div>',
    embeddedApps: [{
        pluginName: 'Restricted App',
        appConfig: {},
        appAreaId: 'embedded-app-host',
    }],
});
