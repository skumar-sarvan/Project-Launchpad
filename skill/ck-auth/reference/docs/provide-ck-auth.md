# Providing ck-auth in an app (provide-ck-auth)

Put this in one file, for example `src/app/core/http/http.providers.ts`, and add `provideCkHttp()` to the `providers` of `app.config.ts`. This is the set a working project uses. The package needs `@azure/msal-angular` and `@azure/msal-browser` installed (they are peer packages of ck-auth).

```ts
import { EnvironmentProviders, importProvidersFrom, makeEnvironmentProviders } from '@angular/core';
import { CK_AUTH_CONFIG, CKAesCryptoHelper, CKAuthGuard, CKAuthModule, CKAuthService, CKGuestGuard, HttpHelper } from '@ck-core/ck-auth';
import { ENVIRONMENT } from '@ck-core/ck-controls';
import { MSAL_INSTANCE, MsalModule, MsalService } from '@azure/msal-angular';
import { InteractionType, IPublicClientApplication, PublicClientApplication } from '@azure/msal-browser';
import { environment } from '../../../environments/environment';

function msalInstanceFactory(): IPublicClientApplication {
  return new PublicClientApplication({
    auth: {
      // Without a Microsoft client id, a placeholder keeps the library happy. Microsoft sign-in stays off.
      clientId: environment.microsoftClientId || '00000000-0000-0000-0000-000000000000',
      authority: 'https://login.microsoftonline.com/common',
      redirectUri: environment.applicationUrl,
    },
    cache: { cacheLocation: 'localStorage' },
  });
}

export function provideCkHttp(): EnvironmentProviders {
  return makeEnvironmentProviders([
    importProvidersFrom(
      CKAuthModule,
      MsalModule.forRoot(
        msalInstanceFactory(),
        { interactionType: InteractionType.Redirect },
        { interactionType: InteractionType.Redirect, protectedResourceMap: new Map() },
      ),
    ),
    { provide: CK_AUTH_CONFIG, useValue: environment },
    { provide: ENVIRONMENT, useValue: environment },
    { provide: MSAL_INSTANCE, useFactory: msalInstanceFactory },
    CKAesCryptoHelper,
    CKAuthService,
    HttpHelper,
    CKAuthGuard,
    CKGuestGuard,
    MsalService,
  ]);
}
```

The `environment` object must have the keys of `CKAuthConfigModel`: `projectName`, `production`, `apiAuthUrl`, `queryUrl`, `commandUrl`, `applicationUrl`, `loginRoute`, `homeRoute`, `apiAuthentication` (`{ header, key }`), `tenantId`, `portalTypeId`, `facebookAppId`, `microsoftClientId`, `googleClientId`, `defaultImageUrl`. Launchpad's API page writes all of them.

## A login page, in outline

```ts
private readonly authSvc = inject(AuthService);
private readonly ckAuthSvc = inject(CKAuthService);

form = this.fb.group({
  username: ['', [Validators.required, Validators.email]],
  password: ['', [Validators.required, Validators.minLength(6)]],
  portalTypeId: [environment.portalTypeId],
  rememberMe: [true],
});

submit(): void {
  if (this.form.invalid) { this.form.markAllAsTouched(); return; }
  this.loading.set(true);
  this.authSvc.Login(this.form.getRawValue()).subscribe({
    next: (reply) => {
      const envelope = reply as { isSuccess: boolean; message?: string; data: LoginData };
      if (!envelope.isSuccess) { this.loading.set(false); this.toast.error(envelope.message ?? 'Could not sign in.'); return; }
      this.ckAuthSvc.SaveUser(toAuthData(envelope.data) as never);
      window.location.href = environment.homeRoute || '/';
    },
    error: (e: { message?: string }) => { this.loading.set(false); this.toast.error(e.message ?? 'Could not sign in.'); },
  });
}
```
