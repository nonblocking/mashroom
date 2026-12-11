
# Mashroom Messaging External Provider MQTT

Plugin for [Mashroom Server](https://www.mashroom-server.com), a **Microfrontend Integration Platform**.

This plugin allows using an MQTT server as an external provider for the [mashroom-messaging](../mashroom-messaging) plugin.
This enables cluster support for server side messaging and also allows communication with third party systems.

## Usage

If *node_modules/@mashroom* is configured as a plugin path, add **@mashroom/mashroom-messaging-external-provider-mqtt** as *dependency*.

To activate this provider configure the [mashroom-messaging](../mashroom-messaging) plugin like this:

```json
{
    "plugins": {
        "Mashroom Messaging Services": {
            "externalProvider": "Mashroom Messaging External Provider MQTT"
        }
    }
}
```

And configure this plugin like this in the server config file:

```json
{
  "plugins": {
        "Mashroom Messaging External Provider MQTT": {
            "internalTopic": "mashroom",
            "mqttConnectUrl": "mqtt://localhost:1883",
            "mqttProtocolVersion": 4,
            "mqttQoS": 1,
            "mqttUser": null,
            "mqttPassword": null,
            "rejectUnauthorized": true
        }
    }
}
```

 * _internalTopic_: The base topic the server should use for internal messages. E.g., if the value is *mashroom/test*
    all messages published internally are prefixed with *mashroom/test* before being published to MQTT and at the same time
    this provider listens to *mashroom/test/#* for messages (Default: mashroom)
 * _mqttConnectUrl_: MQTT connect URL (Default: mqtt://localhost:1883)
 * _mqttProtocolVersion_: MQTT protocol version (3, 4 or 5) (Default: 4)
 * _mqttQoS_: Quality of service level (0, 1, or 2) (Default: 1)
 * _mqttUser_: Optional MQTT username (Default: null)
 * _mqttPassword_: Optional MQTT password (Default: null)
 * _rejectUnauthorized_: If you use mqtts or wss with a self-signed certificate, set it to false (Default: true)
