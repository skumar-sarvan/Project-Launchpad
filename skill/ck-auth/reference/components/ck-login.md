# ck-login

- Library: `@ck-core/ck-auth` 19.0.12
- Kind: component
- Class: `CKLoginComponent`
- Standalone: no
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `heading` | `string` |  |  |
| `subHeading` | `string` |  |  |
| `showForgot` | `boolean` |  |  |
| `buttonText` | `string` |  |  |
| `inputClass` | `string` |  |  |
| `formClass` | `string` |  |  |
| `showLabel` | `boolean` |  |  |
| `initFormFn` | `(formBuilder: FormBuilder) => FormGroup` |  |  |
| `submitFn` | `(formValue: any) => void \| Observable<any> \| Promise<any>` |  |  |
| `headerReverse` | `boolean` |  |  |
| `eyeShowUrl` | `string` |  |  |
| `eyeHideUrl` | `string` |  |  |
| `showGoogleLogin` | `boolean` |  |  |
| `showMicrosoftLogin` | `boolean` |  |  |
| `showFacebookLogin` | `boolean` |  |  |

## Outputs

| Event | Carries | Notes |
| --- | --- | --- |
| `forgotPassword` | `any` |  |

## Content slots

- `*`

_Written from the library's typings. Only the inputs and outputs above exist._