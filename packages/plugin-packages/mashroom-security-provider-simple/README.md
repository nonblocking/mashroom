
# Mashroom Security Simple Provider

Plugin for [Mashroom Server](https://www.mashroom-server.com), a **Microfrontend Integration Platform**.

This plugin adds a simple, JSON file-based security provider.

## Usage

If *node_modules/@mashroom* is configured as a plugin path, add **@mashroom/mashroom-security-provider-simple** as *dependency*.

To activate this provider configure the [Mashroom Security](../mashroom-security) plugin like this:

```json
{
    "plugins": {
        "Mashroom Security Services": {
            "provider": "Mashroom Security Simple Provider"
        }
    }
}
```

And configure this plugin like this in the server config file:

```json
{
  "plugins": {
        "Mashroom Security Simple Provider": {
            "users": "./users.json",
            "loginPage": "/login",
            "authenticationTimeoutSec": 1200
        }
    }
}
```

 * _users_: The path to the JSON file with user and role definitions (Default: ./users.json)
 * _loginPage_: The path to redirect to if a restricted resource is requested but the user is not logged in yet (Default: /login)
 * _authenticationTimeoutSec_: The inactivity time that the authentication expires after. Since this plugin uses the session to store the timestamp, make sure the session _cookie.maxAge_ is greater than this value (Default: 1200)

 The content of the JSON file might look like this.

 ```json
{
    "$schema": "https://www.mashroom-server.com/schemas/mashroom-security-simple-provider-users.json",
    "users": [
        {
            "username": "admin",
            "displayName": "Administrator",
            "email": "xxxxx@xxxx.com",
            "pictureUrl": "xxxx",
            "passwordHash": "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918",
            "extraData": {
                "firstName": "John",
                "lastName": "Do"
            },
            "roles": [
                "Administrator"
            ],
            "secrets": {
                "token": "xxxxxxx"
            }
        },
        {
            "username": "john",
            "displayName": "John Do",
            "passwordHash": "96d9632f363564cc3032521409cf22a852f2032eec099ed5967c0d000cec607a",
            "roles": [
                "User",
                "PowerUser"
            ]
        }
    ]
}

```

The _passwordHash_ is the SHA256 hash of the password. _displayName_, _email_ and _pictureUrl_ are optional.
_extraData_ will be mapped to _user.extraData_ and _secrets_ will be mapped to _user.secrets_.
