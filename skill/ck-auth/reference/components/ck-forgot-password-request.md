# ck-forgot-password-request

- Library: `@ck-core/ck-auth` 19.0.12
- Kind: component
- Class: `CKForgotPasswordRequestComponent`
- Standalone: no
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `heading` | `string` |  |  |
| `subHeading` | `string` |  |  |
| `sendButtonLabel` | `string` |  |  |
| `emailPlaceholder` | `string` |  |  |
| `redirectUrlForVerify` | `string` |  |  |
| `inputClass` | `string` |  |  |
| `formClass` | `string` |  |  |
| `showLabel` | `boolean` |  |  |
| `headerReverse` | `boolean` |  |  |
| `initFormFn` | `(fb: FormBuilder) => any` |  |  |
| `submitFn` | `(formValue: any) => void \| Promise<any> \| any` |  |  |

## Outputs

| Event | Carries | Notes |
| --- | --- | --- |
| `requested` | `string` |  |

## Content slots

- `*`

_Written from the library's typings. Only the inputs and outputs above exist._