# CoreKit auth (ck-auth)

`@ck-core/ck-auth` is the sign-in package for CoreKit apps. It gives a project the login, forgot-password and account-verification components, the services that log a user in and keep the session, and two route guards. It is built on NgModules (`CKAuthModule`) and is set up once, with a config object (`CK_AUTH_CONFIG`).

This guide was made from the package's typings (version 19.0.12) and from how a project that uses it is set up. If the project has a newer version installed, check a reference page before relying on a detail, and say so if something does not match.

## Rules

- **Use ck-auth for every login, forgot password, reset password and account verification page in a CoreKit project.** Do not write a login service of your own, and do not store tokens by hand.
- **Provide `CK_AUTH_CONFIG` with the project's `environment`.** The environment files written by Launchpad's API page already have the keys it reads (`apiAuthUrl`, `commandUrl`, `queryUrl`, `apiAuthentication`, `tenantId`, `portalTypeId`, `loginRoute`, `homeRoute`, `applicationUrl`). Read `src/environments/environment.ts` before using any API address. Never type an address into a page or a service.
- **Public auth pages use `CKGuestGuard`** (it sends a signed-in user to the home page). **Every other page uses `CKAuthGuard`** (it sends a signed-out user to the login page).
- **Sign in with `AuthService.Login(form.getRawValue())`.** The form has `username` (the email), `password`, `portalTypeId` (from `environment.portalTypeId`) and `rememberMe`. The reply is an envelope: `{ isSuccess, message, data }`. When `isSuccess` is false, show `message` in a toast and stay on the page.
- **On success, save the session with `CKAuthService.SaveUser(...)`**, then go to `environment.homeRoute` (a full page load means the app starts with the token in place).
- **Sign out** with `CKAuthService.Logout()` after `AuthService.Logout(tenantId)`.
- **Build the login page with CK controls** (`ck-input`, `ck-button`) and the services below when the design is custom. Use the ready-made `ck-login` component when no special design is asked for. Either way the page must still follow every rule for CK pages (labels, states, wording, accessibility).
- **Do not invent methods.** Only the services and components on the reference pages exist. Read a page with `get_library_docs` before using it.

## The pieces

| Need | Use |
| --- | --- |
| A complete login form | `<ck-login>` (inputs: `heading`, `subHeading`, `buttonText`, `showForgot`, `showGoogleLogin`, `showMicrosoftLogin`, `showFacebookLogin`; output: `forgotPassword`). Since 22.0.1 it also has `overrides` (a `CKLoginOverrides` object that replaces steps of the login flow: `initForm`, `onSubmit`, `handleLoginResponse`, `handleLoginSuccess`, `setData`, `afterLoginSuccess`, `handleTwoFactor`, `handleMultipleTenants`, social sign-in starters) and the booleans `showRules` and `showMeter`. |
| A custom login form | `AuthService.Login`, then `CKAuthService.SaveUser` |
| Forgot password, three steps | `<ck-forgot-password-request>` then `<ck-forgot-password-verify>` then `<ck-forgot-password-reset>`, or `PasswordService.sendOTP`, `verifyOTP`, `ResetPassword` |
| Verify an account, set a first password | `<ck-account-verify>`, or `PasswordService.accountSendVerification`, `accountVerify`, `passwordSet` |
| Second step after login | `<ck-otp-verify>` or `MfaService.OtpVerification`, `ResendOtp` |
| Several tenants for one user | `<ck-tenantlist-popup>` (input `tenantUsers`; output `tenantSelected`) |
| User menu in the header | `<app-ck-user-menu-popup>` (input `menuItems`; output `menuSelect`) |
| Protect routes | `canActivate: [CKAuthGuard]`, public pages `canActivate: [CKGuestGuard]` |
| Calls with the stored token | `HttpHelper` (`get`, `post`, `put`, `patch`, `delete`). Check an existing service in the project first and follow it. |

## Newer inputs (22.0.1)

Checked against the published `@ck-core/ck-auth` 22.0.1 typings; the skill was first learned from 19.0.12. `ck-login`, `ck-account-verify` and `ck-forgot-password-reset` take `showRules` and `showMeter` (booleans; the typings do not say more, so confirm the effect in the preview before relying on it). `ck-login`, `ck-forgot-password-request`, `ck-forgot-password-verify`, `ck-otp-verify`, `ck-account-verify` and `ck-forgot-password-reset` each take `overrides`, an object of functions that replaces a step of that component's flow (types `CKLoginOverrides`, `CKForgotPasswordOverrides`, `CKOtpVerifyOverrides`, `CKAccountVerifyOverrides`, all exported from the package). Prefer the defaults. Use `overrides` only when the project already does.

## Routes

```ts
{ path: 'login', loadComponent: () => import('./pages/auth/login/login').then((m) => m.LoginPage), canActivate: [CKGuestGuard] },
{ path: 'forgot-password', loadComponent: ..., canActivate: [CKGuestGuard] },
{ path: 'reset-password', loadComponent: ..., canActivate: [CKGuestGuard] },
{ path: 'customers', loadComponent: ..., canActivate: [CKAuthGuard] },
{ path: '**', redirectTo: 'login' },
```

## Saving the session

`CKAuthDataModel` is what `SaveUser` takes: `id`, `token`, `refreshToken`, `expiryIn`, `name`, `role` (an array), `isAuthenticated`, `AspNetUserId`, and `moreInfo` (anything else the app needs, such as the email, the tenant id and permissions). Map it from the login reply: `data.accessToken` becomes `token`, `data.refreshToken` becomes `refreshToken`, `data.accessTokenExpiryIn` becomes `expiryIn`, the first and last name become `name`, `data.tenantUser.role` becomes `role`.

## Setting it up

The providers (`CKAuthModule`, `CK_AUTH_CONFIG`, `ENVIRONMENT` from ck-controls, `CKAesCryptoHelper`, `CKAuthService`, `HttpHelper`, both guards) and the Microsoft sign-in library it needs (`MsalModule`, from `@azure/msal-angular` and `@azure/msal-browser`) are shown in the reference page `provide-ck-auth`. Read it when a project does not have them yet. Set up only once, in the app providers.

## Not covered here

- Social sign-in (Google, Microsoft, Facebook) needs client ids in the environment (`microsoftClientId`, `googleClientId`, `facebookAppId`). Leave the buttons off unless the developer has them.
- Anything after sign-in (roles, permissions screens) is the app's own work. `role` and `moreInfo` carry what the API sent.
- The package version this guide came from is older than Angular 22's. After a project installs the newer package, check Launchpad's skill update notice and the reference pages.
