
# Mashroom Portal Open Microfrontends Support

Plugin for [Mashroom Server](https://www.mashroom-server.com), a **Microfrontend Integration Platform**.

This plugin loads support for registering and loading [OpenMicrofrontends](https://open-microfrontends.org) compatible Microfrontends
in the [Mashroom Portal](../mashroom-portal).

## Usage

If *node_modules/@mashroom* is configured as a plugin path, add **@mashroom/mashroom-portal-open-microfrontends-support** as *dependency*.

After that you can register [OpenMicrofrontends](https://open-microfrontends.org) compatible Microfrontends like any other *remote plugin*, e.g.,
by opening */mashroom/admin/ext/remote-plugin-packages* and pasting the Microfrontend URL into the form.

### Kubernetes Annotations

If the Microfrontends are registered by the [Kubernetes Remote Package Scanner](../mashroom-remote-package-scanner-kubernetes),
the following annotations on the Kubernetes service are supported:

| Annotation                               | Description                                                                                                | Default                                    |
|------------------------------------------|------------------------------------------------------------------------------------------------------------|--------------------------------------------|
| open-microfrontends.org/description-path | The path of the OpenMicrofrontends description. If none is found there, the default paths are tried as well | /microfrontends.yaml, /microfrontends.json |

Example:

```yaml
apiVersion: v1
kind: Service
metadata:
    name: my-microfrontend
    annotations:
        open-microfrontends.org/description-path: /my-description.yaml
```

> [!NOTE]
> Services with *mashroom-server.com/* annotations are considered as native Mashroom remote packages and ignored by this plugin.

### Custom Extensions

This plugin supports some custom annotations for features OpenMicrofrontends doesn't support out of the box:

 * MASHROOM_ROLE_PERMISSIONS: Same as *rolePermissions* in native Mashroom Portal Apps.
 * MASHROOM_DEFAULT_RESTRICT_VIEW_TO_ROLES: Same as *defaultRestrictViewToRoles* in native Mashroom Portal Apps.
 * MASHROOM_PROXIES_RESTRICT_TO_ROLES: Define *restrictToRoles* for specific proxies.
 * MASHROOM_META_INFO: Will be merged into *metaInfo*.

Example:

```yaml
    annotations:
        # Mashroom extensions
        MASHROOM_ROLE_PERMISSIONS:
            deleteCustomer:
            - role1
            - role2
        MASHROOM_DEFAULT_RESTRICT_VIEW_TO_ROLES:
        - role3
        MASHROOM_PROXIES_RESTRICT_TO_ROLES:
            proxy1:
            - role4
            - role5
        MASHROOM_META_INFO:
            myCustomProperty: myCustomValue
```
