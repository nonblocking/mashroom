
import { loadedPortalAppsInternal } from './MashroomPortalAppServiceImpl';

/*
 * If the page is unloaded we call all willBeRemoved lifecycle hooks to give the Portal Apps the chance
 * to clean up or persist their state properly
 */
export default class PageUnloadHandler {

    install(): void {
        window.addEventListener('pagehide', (event) => {
            if (event.persisted) {
                // The page might be restored from the bfcache, so the Portal Apps must stay intact
                return;
            }

            loadedPortalAppsInternal.forEach((loadedApp) => {
               if (loadedApp.lifecycleHooks && loadedApp.lifecycleHooks.willBeRemoved) {
                   try {
                       const promise = loadedApp.lifecycleHooks.willBeRemoved();
                       if (promise && promise.then) {
                           promise.then(
                               () => {
                                   // nothing to do
                               },
                               (error) => {
                                   console.warn(`Calling willBeRemoved callback of app '${loadedApp.pluginName}' failed`, error);
                               }
                           );
                       }
                   } catch (error) {
                       console.warn(`Calling willBeRemoved callback of app '${loadedApp.pluginName}' failed`, error);
                   }
               }
            });
        });
    }
}

