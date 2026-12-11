# Capacitor Plugin MS auth
This plugin contains an implementation of MSAL for Capacitor. It is a forked version of [this](https://github.com/recognizegroup/capacitor-plugin-msauth) plugin, which has been 
amended to include the ability to force a token refresh when calling the MSAL `aquireTokenSilent` metho via passing of a `forceRefresh` (boolean) parameter. 

## Installation
### Requirements
- Node.js 24 or newer (the repo enforces this via `engines`, `.npmrc`, and `.nvmrc`)
- Capacitor 8.6.0 or newer within Capacitor 8
- iOS: Swift Package Manager based iOS project (CocoaPods is not supported from v4), iOS 17+. The plugin uses MSAL 2.16.0 or newer within MSAL 2.

### Upgrading from v3 (CocoaPods) to v4 (SPM)
v4 is a breaking change for iOS: the CocoaPods podspec has been removed and the plugin is distributed as a Swift package only.
1. Migrate your app's iOS project to SPM: `npx cap spm-migration-assistant` (see the [Capacitor SPM migration guide](https://capacitorjs.com/docs/ios/spm)).
2. Set your app's iOS deployment target and the minimum iOS platform in `ios/App/CapApp-SPM/Package.swift` to iOS 17 or newer (required by MSAL 2.16.0).
3. Update `@capacitor/core`, `@capacitor/android`, and `@capacitor/ios` to matching Capacitor 8 versions, at least 8.6.0.
4. `npm install @dvsa/capacitor-plugin-msauth@4` and `npx cap sync ios`.
5. Confirm `DvsaCapacitorPluginMsauth` appears in `ios/App/CapApp-SPM/Package.swift`. The AppDelegate `import DvsaCapacitorPluginMsauth` and `MsAuthPlugin.checkAppOpen(...)` code is unchanged.

Android and web are unaffected.

* `npm install @dvsa/capacitor-plugin-msauth`
* `npx cap sync`
* (iOS) This plugin supports **Swift Package Manager (SPM) only** (CocoaPods support was removed in v4). Your iOS project must use SPM: create it with `npx cap add ios --packagemanager SPM`, or migrate an existing CocoaPods project with `npx cap spm-migration-assistant`. `npx cap sync` adds the plugin to your app's `CapApp-SPM` package automatically. See the [Capacitor SPM docs](https://capacitorjs.com/docs/ios/spm).
* Create an app registration
* In the app registration, go to Authentication, and then Add platform, and then iOS/macOS
* You will be asked for a bundle identifier, which you can find in Xcode (under the General tab of your project)
* Do the same for Android. When asked for the package name, use the name defined in `AndroidManifest.xml`.
* In the Signature section, generate a hash for your key. You will need this key hash later.
* (iOS) Add a new keychain group to your project's Signing & Capabilities. The keychain group should be `com.microsoft.adalcache`
* (iOS) Configure URL-schemes by adding the following to your `Info.plist` file:
```
<key>CFBundleURLTypes</key>
<array>
    <dict>
        <key>CFBundleURLSchemes</key>
        <array>
            <string>msauth.$(PRODUCT_BUNDLE_IDENTIFIER)</string>
        </array>
    </dict>
</array>
<key>LSApplicationQueriesSchemes</key>
<array>
    <string>msauthv2</string>
    <string>msauthv3</string>
</array>
```
* (iOS) Add `import DvsaCapacitorPluginMsauth` to the top of the AppDelegate file to ensure that the library is linked
* (iOS) if your app's AppDelegate already implements a `application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey : Any] = [:]) -> Bool` function, you should add the following code inside this method:
```swift
if MsAuthPlugin.checkAppOpen(url: url, options: options) == true {
    return true
}
```

* (Android) In the `AndroidManifest.xml` file, append the following code within the `<application>` section:
```xml
<activity
        android:name="com.microsoft.identity.client.BrowserTabActivity"
        android:exported="true">
    <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="msauth"
              android:host="<package name>"
              android:path="/<key hash, with prepending slash>" />
    </intent-filter>
</activity>
```

Note that there are two placeholders, one for you package name and one for the key hash.

* (Android) Add the following snippet to the `build.gradle` file in the `android/` folder
```gradle
allprojects {
    repositories {
        maven {
            url 'https://pkgs.dev.azure.com/MicrosoftDeviceSDK/DuoSDK-Public/_packaging/Duo-SDK-Feed/maven/v1'
        }
    }
}
```

* (Android) Register the plugin in the main activity

## Usage
Usage of the plugin is fairly simple, as it has just two methods: `login` and `logout`.

### Login
```typescript
import {Plugins} from '@capacitor/core';

const {MsAuthPlugin} = Plugins;

const result = await MsAuthPlugin.login({
    clientId: '<client id>',
    tenant: '<tenant, defaults to common>',
    domainHint: '<domainHint>',
    scopes: ['<scopes, defaults to no scopes>'],
    keyHash: '<Android only, the key hash as obtained above>',
    authorityType: '<AAD/B2C/CIAM>',
    authorityUrl: '<To sign the user into a specific CIAM tenant, configure with a specific authority. For example: https://xxx.ciamlogin.com/dddd5555-eeee-6666-ffff-00001111aaaa>', 
    redirectUri: '<Optional web-only redirect URI used for interactive login (acquireTokenRedirect)>',
    silentRedirectUri: '<Optional web-only redirect bridge URI used for silent renewal in a hidden iframe>',
    forceRefresh: '<Optional boolean, forces a fresh token instead of using cached token. Defaults to false>',
});

const accessToken = result.accessToken;
```

`redirectUri` is supported in the web implementation for interactive login (`acquireTokenRedirect`) and is ignored on Android and iOS.

On web, interactive login is redirect-based: the first `login()` call may redirect the browser and will not return tokens until the app loads again and `login()` is called to process the redirect result.

#### Web silent renewal (`silentRedirectUri`)
Microsoft Entra ID issues single-page app refresh tokens with a fixed 24-hour lifetime. Without `silentRedirectUri`, the web implementation sends users through interactive login every time that token expires.

When `silentRedirectUri` is set, MSAL can renew tokens in a hidden iframe using the user's existing Entra session (`prompt=none`). Interactive login is only used if that also fails, for example when the session has ended or the browser blocks the request.

Since MSAL Browser v5, the hidden iframe returns its response through a redirect bridge page. To enable silent renewal:

1. Add a page to your app, served from the same origin, that only calls `broadcastResponseToMainFrame()`:
   ```typescript
   import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge';

   broadcastResponseToMainFrame().catch((error) => console.error(error));
   ```
   Bundle it with your app (do not load it from a CDN). Serve it with `Cache-Control: no-store` and without a `Cross-Origin-Opener-Policy` header. Add `@azure/msal-browser` as a direct dependency with the same version range as this plugin, so the bridge and the plugin use the same MSAL version.
2. Register the page's full URL (for example `https://app.example.com/redirect.html`) as a **Single-page application** redirect URI on the app registration. It must match exactly, including the path.
3. Pass that URL as `silentRedirectUri` to `login()`.

Do not point `silentRedirectUri` at a normal application route: the iframe would load the whole app and cannot relay the response. See Microsoft's [redirect bridge guide](https://github.com/AzureAD/microsoft-authentication-library-for-js/blob/dev/lib/msal-browser/docs/redirect-bridge.md) for framework-specific setup.

### Logout
```typescript
import {Plugins} from '@capacitor/core';

const {MsAuthPlugin} = Plugins;

await MsAuthPlugin.logout({
    clientId: '<client id>',
    tenant: '<tenant, defaults to common>',
    domainHint: '<domainHint>',
    keyHash: '<Android only, the key hash as obtained above>',
});
```

On web, logout now uses redirect-based sign-out and clears the local MSAL token cache before redirecting.

## License and Attribution

This project is licensed under the GNU Lesser General Public License v3.0 (LGPL-3.0).

### Original Work
This is a derivative work based on the original [capacitor-plugin-msauth](https://github.com/recognizegroup/capacitor-plugin-msauth) by Recognize Group, which is also licensed under LGPL-3.0.

### Copyright Notice
- Copyright (C) 2021 Recognize Group (original work)
- Copyright (C) 2026 DVSA (Driver and Vehicle Standards Agency) (derivative work)

### Key Modifications in This Fork
- Added `forceRefresh` support to `login` options, passed through to MSAL `acquireTokenSilent`
- Added optional `redirectUri` support to `login` options for web interactive sign-in (`acquireTokenRedirect`) only
- Added optional `silentRedirectUri` support to `login` options for web silent renewal via a redirect bridge page

### License Terms
This library is free software; you can redistribute it and/or modify it under the terms of the GNU Lesser General Public License as published by the Free Software Foundation; either version 3 of the License, or (at your option) any later version.

This library is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Lesser General Public License for more details.

You should have received a copy of the GNU Lesser General Public License along with this library; if not, see <https://www.gnu.org/licenses/>.

### LGPL-3.0 Compliance
As required by the LGPL-3.0 license:
- This work retains the original copyright notices
- Source code is available under the same license terms
- Any modifications are clearly documented
- Users are free to modify and redistribute under LGPL-3.0 terms

