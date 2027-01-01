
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
            "passwordHash": "scrypt:16384:8:5:M2ayn8hJRw27ScyCd4Iz+g==:qFowmHa3oMk+iU+aCMqwn5a/vwt1RnWsXc30T1W9uW8=",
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
            "passwordHash": "scrypt:16384:8:5:bferYSvjdEBxhlP0w+gsaw==:pavecjEH/so1HGFZy7j3L6Yl9vlQU2PWkZRf0DUFKCQ=",
            "roles": [
                "User",
                "PowerUser"
            ]
        }
    ]
}

```

The _passwordHash_ is the salted [scrypt](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback) hash
of the password in the form `scrypt:<N>:<r>:<p>:<salt base64>:<hash base64>`. You can generate it like this:

```sh
node -e "const c=require('crypto'),s=c.randomBytes(16),[N,r,p]=[16384,8,5];console.log(['scrypt',N,r,p,s.toString('base64'),c.scryptSync(process.argv[1],s,32,{N,r,p}).toString('base64')].join(':'))" 'my-password'
```

Unsalted SHA256 hashes still work, but they are easy to crack and should only be used for testing.

_displayName_, _email_ and _pictureUrl_ are optional.
_extraData_ will be mapped to _user.extraData_ and _secrets_ will be mapped to _user.secrets_.
