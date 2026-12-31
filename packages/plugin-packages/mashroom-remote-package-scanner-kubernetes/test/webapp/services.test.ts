import context from '../../src/js/context';
import servicesRoute from '../../src/js/webapp/routes/services';
import {createService} from '../scanner/test-utils';
import type {KubernetesService} from '../../src/js/types';

const render = (service: KubernetesService) => {
    context.services = [service];
    const request: any = {
        baseUrl: '/',
        pluginContext: {
            services: {
                core: {
                    pluginService: {
                        getPotentialPluginPackagesByScanner: () => [{
                            url: service.url,
                            processedOnce: true,
                            status: 'processed',
                        }],
                    },
                },
            },
        },
    };
    const response: any = {render: jest.fn()};
    servicesRoute(request, response);
    return response.render.mock.calls[0][1].services[0];
};

describe('services route', () => {

    it('shows if an update is in progress', () => {
        expect(render(createService({updateInProgress: true})).status).toBe('Update in progress');
        expect(render(createService({updateInProgress: false})).status).toBe('Processed');
    });

    it('gives errors precedence', () => {
        expect(render(createService({updateInProgress: true, error: 'foo'})).status).toBe('Error');
    });
});
