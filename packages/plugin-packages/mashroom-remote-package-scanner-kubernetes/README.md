
# Mashroom Remote Package Scanner Kubernetes

Plugin for [Mashroom Server](https://www.mashroom-server.com), a **Microfrontend Integration Platform**.

This plugin scans for remote plugin packages in a Kubernetes cluster.
It *watches* Kubernetes namespaces and services with given labels which will be checked for plugins.

It also watches Pods for new image versions and removes plugin packages if no running Pod can be found.

> [!IMPORTANT]
> A remote plugin package **must** expose a definition file, typically */mashroom.json*.
> You can use a *mashroom-server.com/remote-plugins-definition-path* annotation on the K8S service to tell Mashroom where to find it.

Currently, only the following plugin types are known to be supported:

* portal-app
* portal-app2
* portal-layouts
* portal-page-enhancement (only if no bootstrap is defined)

## Usage

If *node_modules/@mashroom* is configured as a plugin path, add **@mashroom/mashroom-remote-package-scanner-kubernetes** as *dependency*.

You can override the default config in your Mashroom server config like this:

```json
{
  "plugins": {
      "Mashroom Remote Package Scanner Kubernetes": {
          "namespaceLabelSelector": ["microfrontends=true"],
          "namespaces": null,
          "serviceLabelSelector": ["microfrontends=true"],
          "serviceNameFilter": ".*"
        }
    }
}
```

* _namespaceLabelSelector_: Label selector(s) for namespaces, can be a single string or an array, can also be null (Default: microfrontends=true)
* _namespaces_: A distinct list of Kubernetes namespaces to check, can be null if _namespaceLabelSelector_ is set (Default: null)
* _serviceLabelSelector_: Label selector(s) for services, can be a single string or an array, can be null (Default: microfrontends=true)
* _serviceNameFilter_: A regular expression for services that should be checked (case-insensitive). (Default: ".*")

**A more complex example**

Select all services with the label *microfrontends=true* and not label *channel=alpha* in all namespaces with label *environment=development* and *tier=frontend*:

```json
{
  "plugins": {
      "Mashroom Remote Package Scanner Kubernetes": {
          "namespaceLabelSelector": ["environment=development,tier=frontend"],
          "serviceLabelSelector": ["microfrontends=true,channel!=alpha"]
        }
    }
}
```

## Annotations

You can use annotations on Kubernetes services to help Mashroom understand the setup:

| Annotation                                         | Description                                                                                                                                                           | Default                        |
|----------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------|
| mashroom-server.com/remote-plugins-definition-path | The path of the plugins definition                                                                                                                                    | /mashroom.json, /mashroom.yaml |
| open-microfrontends.org/microfrontends             | The service actually contains OpenMicrofrontend compliant Apps, requires [mashroom-portal-open-microfrontends-support](../mashroom-portal-open-microfrontends-support) |                                |
| open-microfrontends.org/description-path           | The path of the OpenMicrofrontends description                                                                                                                        | /microfrontends.yaml           |

## How registration and updates work

A Kubernetes service is registered as remote plugin package as soon as at least one Pod is available. A Pod is considered if

 * it is in the same namespace as the service and matches the service *selector*
 * it is running, all its containers are ready, and it is not terminating
 * one of its containers declares the *targetPort* of the service in *ports*, either by number (*containerPort*) or by *name*

The image tag of that container is used as version of the plugin package. It has precedence over the version in *package.json* and the build manifest,
and doesn't need to be a valid semantic version. Changes are processed with a short delay (about 1 second).

| Situation                                        | What happens                                                                                                                                                         |
|--------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| The first Pod is available                       | The plugin package is registered with the image tag as version                                                                                                       |
| Rolling update: Pods with different tags running | The current version is kept and the Admin UI shows *Update in progress*, because until the update is finished any request could be answered by an old or a new Pod    |
| Rolling update finished: all Pods have one tag   | The plugin package is updated to the new version                                                                                                                     |
| Mashroom gets started during a rolling update    | The plugin package is registered with the image tag of the **oldest** Pod and updated when the rolling update is finished                                            |
| No Pod is available anymore                      | The plugin package is removed                                                                                                                                        |
| No container declares the *targetPort*           | The Admin UI shows an error. The plugin package is not registered, or the current version is kept                                                                    |
| The connection to the Kubernetes API is lost     | The plugin reconnects automatically. Pods deleted in the meantime are removed a few seconds later                                                                    |

**Not supported**

 * Canary deployments, or any other setup where Pods with different image tags run permanently behind the same service:
   the current version is kept, and the Admin UI permanently shows *Update in progress*
 * Updates that reuse an image tag (e.g. *latest*): a new image with the same tag is not detected, so always use a new tag for a new version
 * Headless services

> [!NOTE]
> During a rolling update the assets of the current version might already be delivered by a new Pod.
> So, if the asset names contain a hash, loading them can temporarily fail until the update is finished.
>
> This can be mitigated if a reverse proxy is caching static assets, which is always a good idea.

> [!NOTE]
> Changed annotations of a service (e.g. a new *mashroom-server.com/remote-plugins-definition-path*) are only applied together with a new image tag,
> so the service and the deployment should be updated at the same time.
> To apply them without a new image tag, re-create the service, scale the deployment down to zero and up again, or restart Mashroom.

## Setup Kubernetes access

This plugin uses the Kubernetes API and requires the following permissions:

 * **watch** for namespaces cluster-wide
 * **watch** for services in all namespaces with plugins (or cluster-wide)
 * **watch** for pods in all namespaces with plugins (or cluster-wide)

To allow this plugin to use the Kubernetes API you need to attach a Kubernetes **Service Account** with the correct permissions to the deployment.

Here is a possible setup with cluster-wide permissions:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: list-namespaces-services-cluster-role
rules:
  - apiGroups:
      - ""
    resources:
      - services
      - pods
      - namespaces
    verbs:
      - watch
```

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: mashroom-portal
  namespace: default
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: mashroom-portal-role-binding
subjects:
  - kind: ServiceAccount
    name: mashroom-portal
    namespace: default
roleRef:
  kind: ClusterRole
  name: list-namespaces-services-cluster-role
  apiGroup: rbac.authorization.k8s.io
```

And in your deployment resource state the Service Account name:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
    name: mashroom-portal
    namespace: default
spec:
    # ...
    template:
        # ...
        spec:
            containers:
                - name: mashroom-portal
                # ...
            serviceAccountName: mashroom-portal
```
