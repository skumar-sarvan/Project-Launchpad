# ck-otp-verify

- Library: `@ck-core/ck-auth` 19.0.12
- Kind: component
- Class: `CKOtpVerifyComponent`
- Standalone: no
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `headingText` | `string` |  |  |
| `emailMessageText` | `string` |  |  |
| `appMessageText` | `string` |  |  |
| `resendButtonText` | `string` |  |  |
| `verifyButtonText` | `string` |  |  |
| `sendViaAuthenticatorText` | `string` |  |  |
| `sendViaEmailText` | `string` |  |  |
| `waitMessageText` | `string` |  |  |
| `portalTypeId` | `PortalTypeEnum` |  |  |
| `successRedirect` | `string` |  |  |
| `otpWaitTime` | `number` |  |  |
| `headerReverse` | `boolean` |  |  |
| `initFormFn` | `(fb: FormBuilder) => FormGroup` |  |  |
| `submitFn` | `(formValue: any) => void` |  |  |

## Content slots

- `*`

_Written from the library's typings. Only the inputs and outputs above exist._