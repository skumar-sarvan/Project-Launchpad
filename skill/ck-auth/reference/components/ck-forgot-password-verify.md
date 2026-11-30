# ck-forgot-password-verify

- Library: `@ck-core/ck-auth` 19.0.12
- Kind: component
- Class: `CKForgotPasswordVerifyComponent`
- Standalone: no
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `heading` | `string` |  |  |
| `subHeading` | `string` |  |  |
| `verifyButtonLabel` | `string` |  |  |
| `resendButtonLabel` | `string` |  |  |
| `otpPlaceholder` | `string` |  |  |
| `newPasswordPlaceholder` | `string` |  |  |
| `confirmPasswordPlaceholder` | `string` |  |  |
| `emailFromRequest` | `string` |  |  |
| `redirectUrlForAfterVerify` | `string` |  |  |
| `inputClass` | `string` |  |  |
| `formClass` | `string` |  |  |
| `showLabel` | `boolean` |  |  |
| `headerReverse` | `boolean` |  |  |
| `initFormFn` | `(fb: FormBuilder) => any` |  |  |
| `submitFn` | `(formValue: any) => void \| Promise<any> \| any` |  |  |

## Outputs

| Event | Carries | Notes |
| --- | --- | --- |
| `verified` | `string` |  |

## Content slots

- `*`

_Written from the library's typings. Only the inputs and outputs above exist._