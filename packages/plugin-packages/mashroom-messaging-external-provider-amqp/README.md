
# Mashroom Messaging External Provider AMQP

Plugin for [Mashroom Server](https://www.mashroom-server.com), a **Microfrontend Integration Platform**.

This plugin allows using an AMQP 1.0 compliant broker as an external provider for the [mashroom-messaging](../mashroom-messaging) plugin.
This enables cluster support for server side messaging and also allows communication with third party systems.

## Usage

If *node_modules/@mashroom* is configured as a plugin path, add **@mashroom/mashroom-messaging-external-provider-amqp** as *dependency*.

To activate this provider configure the [mashroom-messaging](../mashroom-messaging) plugin like this:

```json
{
    "plugins": {
        "Mashroom Messaging Services": {
            "externalProvider": "Mashroom Messaging External Provider AMQP"
        }
    }
}
```

And configure this plugin like this in the server config file:

```json
{
  "plugins": {
        "Mashroom Messaging External Provider AMQP": {
              "internalRoutingKey": "mashroom",
              "brokerTopicExchangePrefix": "/topic/",
              "brokerTopicMatchAny": "#",
              "brokerHost": "localhost",
              "brokerPort": 5672,
              "brokerUsername": null,
              "brokerPassword": null
        }
    }
}
```

 * _internalRoutingKey_: The base routing key the server should use for internal messages. E.g., if the value is *mashroom.test*
    all messages published internally are prefixed with *mashroom.test* before being published to the broker and at the same time
    this provider listens to *mashroom.test.#* for messages (Default: mashroom)
 * _brokerTopicExchangePrefix_: The prefix for the topic exchange (default: /topic/ (RabbitMQ))
 * _brokerTopicMatchAny_: The wildcard for matching any words (default: # (RabbitMQ))
 * _brokerHost_: AMQP broker host (Default: localhost)
 * _brokerPort_: AMQP broker port (Default: 5672)
 * _brokerUsername_: AMQP broker username (optional)
 * _brokerPassword_: AMQP broker password (optional)

### Broker-specific configuration

*RabbitMQ*

     "brokerTopicExchangePrefix": "/topic/",
     "brokerTopicMatchAny": "#",

*ActiveMQ*

     "brokerTopicExchangePrefix": "topic://",
     "brokerTopicMatchAny": ">",

*Qpid Broker*

     "brokerTopicExchangePrefix": "amq.topic/",
     "brokerTopicMatchAny": "#",

