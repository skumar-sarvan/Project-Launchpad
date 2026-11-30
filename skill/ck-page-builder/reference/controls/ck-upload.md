# ck-upload

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-upload/ck-upload.component.ts` (+ `.html`, `.scss`, `ck-upload.config.ts`), `src/lib/service/storage.service.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-upload` |
| **Class** | `CKFileUploadComponent` (note the capital `CK`) |
| **Forms** | `ControlValueAccessor`. Value: server mode → stored **path** (`string`, or `string[]` with `multiple`); local mode → the `File` (or `File[]`) |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Config** | `CK_UPLOAD_CONFIG` (`InjectionToken<CkUploadConfig>`), `CkUploadHandler`, `CkUploadContext`, helpers `ckDefaultResolvePath`, `ckUploadFileKind`, `ckAcceptHint`, `ckAvatarColor`, `ckFileNameFromPath` |
| **Types** | `CkUploadItem`, `CkUploadGalleryItem`, `CkUploadGalleryMove`, `CkUploadValidationError`, `CkUploadRequestError` |

### Purpose

File upload with drag & drop, validation (type, size, blocked extensions), per-file progress, optional image compression, and several layouts: **drop zone + file card** (default), **box**, **tile** (compact square), **round avatar**, **legacy image preview**, and a **thumbnail gallery** strip.

### When to use

- Documents, images, avatars, logos, product galleries, uploads to your own API.

### When not to use

| Need | Use instead |
|---|---|
| Server-side image processing/cropping | **Not supported** (only an optional client `compress` hook) |
| Resumable / chunked uploads | **Not supported** |
| A media library browser | **Not supported** — the gallery's "From library" tile only emits `galleryAdd`; you build the picker |

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({
  imports: [
    HttpClientModule,
    ReactiveFormsModule,
    CkControlsModule.forRoot({
      apiUrl: 'https://api.example.com',
      defaultImage: { profile: '', default: '' },
      projectName: 'My App',
      apiAuthentication: { header: 'Authorization', key: 'Bearer …' },
    }),
  ],
})
export class AppModule {}
```

**Where the request goes** (first match wins):

1. the control's `[uploadHandler]`
2. `CK_UPLOAD_CONFIG.uploadHandler`
3. `StorageService.uploadFileWithProgress(file)` → `POST {apiUrl}/storage/` (multipart: `file`, `type = ".<ext>"`; header from `apiAuthentication`) — works with or without a trailing slash on `apiUrl`

If none is available the upload fails with "Upload is not configured for this field."

Optional app-wide configuration:

```ts
import { CK_UPLOAD_CONFIG, CkUploadConfig } from '@ck-core/ck-controls';

providers: [{
  provide: CK_UPLOAD_CONFIG,
  useFactory: (media: MediaService): CkUploadConfig => ({
    uploadHandler: (file, ctx) => media.upload(file, ctx.containerName),   // Observable of response or HttpEvents
    resolvePath: (res) => res.data.blobPath,
    resolveUrl: (path) => `https://cdn.example.com/${path}`,
    blockedExtensions: ['exe', 'bat'],
    errorDisplay: 'both',
  }),
  deps: [MediaService],
}];
```

`CkUploadConfig`: `uploadHandler`, `resolvePath`, `resolveUrl`, `compress`, `openPicker`, `blockedExtensions`, `errorDisplay`.

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

### Form

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Parent `ControlContainer`; else host `NgControl` |
| `label` | `string` | `''` | |
| `showCkLabel` | `boolean` | `true` | `false` keeps the label for screen readers only |
| `required` | `boolean \| string` | `false` | Optional by default. Adds `Validators.required` + `*` |
| `disabled` | `boolean \| string \| null` | `false` | |
| `readonly` | `boolean` | `false` | Locks the control (also hides the drop zone in gallery mode) |
| `submitted` | `boolean` (setter) | — | `true` marks the control touched (shows the required error after a failed submit) |
| `initialPath` | `string \| null` (setter) | — | Same as writing a value to the form |
| `hasMargin` | `boolean` | `true` | |
| `hint` | `string` | auto | Helper line **under the drop zone** (replaces the generated "PNG, JPG · up to 5 MB" text). This is not `ck-hint` |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |

### Files

| Input | Type | Default | Notes |
|---|---|---|---|
| `accept` | `string` | `''` | e.g. `".pdf,.docx"`, `"image/*"`. Empty / `*` allows all. Image extensions are also accepted when the MIME type is missing |
| `maxSizeMB` | `number \| null` | `null` | |
| `maxFileSize` | `number \| null` | `null` | Bytes. Wins over `maxSizeMB` |
| `multiple` | `boolean` | `false` | Value becomes an array; files upload **one at a time** |
| `blockedExtensions` | `string[]` | config → `['exe','bat','dll','js','vbs','php','py']` | Always rejected (case-insensitive, no dot) |
| `mode` | `'server' \| 'local'` | `'server'` | `local`: no request, the `File` is the value |

### Upload

| Input | Type | Default | Notes |
|---|---|---|---|
| `uploadHandler` | `CkUploadHandler \| null` | `null` | `(file, { folderName, containerName, kind, fileName }) => Observable<any>`. Return the response, or `HttpEvent`s (`reportProgress: true, observe: 'events'`) for a progress bar, or `{ path, raw }` |
| `resolvePath` | `(response, file) => string` | config → `ckDefaultResolvePath` | Maps response → stored value. Default understands `"name.pdf"`, `{ path }`, `{ blobPath }`, `{ url }`, `{ fileName }`, `{ files:[{ url }] }`, optionally wrapped in `{ data }` |
| `resolveUrl` | `(path) => string` | config → identity | Stored path → displayable URL |
| `folderName` / `containerName` | `string` | `''` | Passed to the handler in `CkUploadContext` |
| `compressImages` | `boolean` | `false` | Needs a `compress` hook (input or config) |
| `compress` | `(file, { maxSizeMB, maxWidthOrHeight, onProgress }) => Promise<File>` | config | Skips SVG; only runs if the file exceeds the size limit (or 1 MB when no limit) |
| `compressMaxWidthOrHeight` | `number` | `1920` | |
| `errorDisplay` | `'inline' \| 'toast' \| 'both'` | config → `'inline'` | `toast` uses `ToastService` (if provided) with class `Error` |

### Display

| Input | Type | Default | Notes |
|---|---|---|---|
| `view` | `'card' \| 'box' \| 'tile'` | `'card'` | `card`: drop zone + file cards; `box`: files inside the bordered box (large preview for one, tile grid for `multiple`); `tile`: one compact square (icons/logos) |
| `tileText` | `string` | `'Add image'` | `tile` view empty text |
| `fileName` | `string` | `''` | Display name for the current single file |
| `hideFileName` | `boolean` | `false` | |
| `showFileList` | `boolean` | `true` | `false` hides the file cards (draw your own from outputs) |
| `dropText` | `string \| null` | `null` → "Drop file(s) here or" | |
| `buttonText` | `string` | `'click to browse'` | |
| `canRemove` | `boolean` | `false` | Shows the remove action |
| `RemoveFileOnly` | `boolean` | `false` | Hide "replace", keep remove |
| `isDragOver` | `boolean` | `false` | Force the drop-zone highlight |
| `isActiveTab` | `boolean` | `false` | Highlight the drop zone whenever a file is dragged over the window |
| `showIcon` | `boolean` | `false` | |
| `profileImage` / `profile` | `boolean` | `false` | Round avatar layout (`profile` is an alias setter) |
| `profileInitials` | `string \| null` | `null` | Avatar fallback initials (colour from `ckAvatarColor`) |
| `preview` | `string` | `''` | Legacy image layout with this default image URL |
| `renderHtml` | `boolean` | `false` | Project `<ng-content>` is rendered as the drop-zone text |

### Gallery

| Input | Type | Default | Notes |
|---|---|---|---|
| `gallery` | `CkUploadGalleryItem[] \| null` | `null` | Thumbnail strip (`{ url, uploading?, progress?, label? }`). Replaces the file cards. The **page owns the list** |
| `featuredIndex` | `number` | `-1` | Featured image index |
| `featuredLabel` | `string` | `'Featured'` | Empty hides the badge and the "set as featured" action |
| `galleryHint` | `string` | `''` | Help text under the strip |
| `showGalleryAdd` | `boolean` | `false` | "From library" tile (emits `galleryAdd`) |
| `galleryAddLabel` / `galleryAddTitle` | `string` | `'From library'` / `'Choose from previously uploaded files'` | |
| `galleryEmptyText` | `string` | `'No images yet'` | Shown when read-only and empty |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `fileSelected` | `File` | A valid file is about to upload |
| `start` | `boolean` (`true`) | Upload of an item starts |
| `isFileUploading` | `boolean` | `true` per start, `false` when the queue is empty |
| `filesQueued` | `{ key, file }[]` | `multiple`: files added to the queue |
| `uploadProgress` | `{ key, progress }` | 0 → 100 per file |
| `uploadComplete` | `{ key, path, raw? }` | Upload (or local accept) finished |
| `uploadFailed` | `{ key }` | A file failed after being queued |
| `uploaded` | `string` | Stored path of an uploaded file (server mode) |
| `complete` | `any` | New value of that file (path, or `File` in local mode) |
| `fileName` (class: `fileNameChange`) | `string` | Original file name |
| `originalFileName` | `string` | Original file name |
| `fileSize` | `number` | Size in MB |
| `remove` / `removed` | `void` | The user removed a file |
| `error` | `CkUploadValidationError \| CkUploadRequestError` | Validation (`fileType`, `fileSize`, `blocked`) or request (`upload`) failure |
| `galleryReorder` | `{ previousIndex, currentIndex }` | Drag, or Alt + ←/→ on a focused thumbnail |
| `galleryRemove` | `number` | Delete clicked (page confirms and removes) |
| `galleryView` | `number` | View clicked |
| `galleryFeatured` | `number` | "Set as featured" clicked / tile double-clicked |
| `galleryAdd` | `void` | "From library" clicked |

Public methods usable via a template ref: `openPicker(event?)`, `removeItem(item?, event?)`, `removeImage()`, `clearFileUpload()` (clears the display only, form value untouched).

---

## E. Validation and patterns

| Check | Where | Message |
|---|---|---|
| Blocked extension | on selection | ".exe files are not allowed" (`blocked`) |
| Type (`accept`) | on selection | "Only PNG, JPG files are allowed" (`fileType`) |
| Size | on selection (or after compression) | "File size must not exceed 5 MB" (`fileSize`); after compression: "<name> is too large. Files must be 5 MB or smaller." |
| `required` | `Validators.required` via `CkManagedValidators` | `ck-error` "{label} is required" |

Messages are shown inline (`.custom-error-msg`, `role="alert"`, id `<id>-error`) and/or as a toast according to `errorDisplay`; otherwise `ck-error` displays form errors when touched. A failed single-file replacement keeps showing the previously stored file.

The control does **not** read `CK_VALIDATION_CONFIG` messages for its own file checks (the `fileType` / `fileSize` templates exist for `CkValidators.fileType` / `fileSize`, which you can add to the control yourself).

---

## F. Examples

### 1. Single document (default API)

```ts
form = this.fb.group({ contract: [null as string | null] });
```

```html
<form [formGroup]="form">
  <ck-upload formControlName="contract" label="Contract" accept=".pdf,.docx" [maxSizeMB]="10"
             [required]="true" [canRemove]="true" (error)="onUploadError($event)"></ck-upload>
</form>
```

### 2. Custom upload handler + path mapping

```ts
uploadHandler: CkUploadHandler = (file, ctx) => this.http.post<{ data: { path: string } }>(
  `/api/media/${ctx.kind}`, this.toForm(file), { reportProgress: true, observe: 'events' });
resolvePath = (res: any) => res.data.path;
resolveUrl = (path: string) => `https://cdn.example.com/${path}`;
```

```html
<ck-upload formControlName="doc" [uploadHandler]="uploadHandler" [resolvePath]="resolvePath" [resolveUrl]="resolveUrl"
           containerName="documents"></ck-upload>
```

### 3. Avatar

```html
<ck-upload formControlName="photo" [profileImage]="true" profileInitials="MK" accept="image/*" [maxSizeMB]="2" [canRemove]="true"></ck-upload>
```

### 4. Tile (logo / icon)

```html
<ck-upload formControlName="logo" view="tile" tileText="Add logo" accept="image/png,image/svg+xml" [canRemove]="true"></ck-upload>
```

### 5. Multiple files

```html
<ck-upload formControlName="attachments" [multiple]="true" view="box" accept="image/*" [maxSizeMB]="5" [canRemove]="true"></ck-upload>
```

The value is `string[]` of stored paths.

### 6. Local mode (no request)

```html
<ck-upload formControlName="file" mode="local" accept=".csv"></ck-upload>
```

```ts
const file = this.form.value.file as File;   // upload yourself on submit
```

### 7. Gallery owned by the page

```html
<ck-upload [multiple]="true" accept="image/*" [gallery]="images" [featuredIndex]="featured" [showGalleryAdd]="true"
           galleryHint="Drag to reorder"
           (filesQueued)="onQueued($event)" (uploadProgress)="onProgress($event)"
           (uploadComplete)="onDone($event)" (uploadFailed)="onFailed($event)"
           (galleryReorder)="move($event)" (galleryRemove)="remove($event)"
           (galleryFeatured)="featured = $event" (galleryAdd)="openLibrary()"></ck-upload>
```

```ts
images: CkUploadGalleryItem[] = [];
onQueued(items: { key: string; file: File }[]) {
  items.forEach(i => this.images.push({ url: URL.createObjectURL(i.file), uploading: true, progress: 0, label: i.file.name }));
}
```

### 8. Toast errors and compression

```html
<ck-upload formControlName="photo" accept="image/*" [maxSizeMB]="1" [compressImages]="true" [compress]="compress" errorDisplay="toast"></ck-upload>
```

```ts
compress = (file: File, o: CkUploadCompressOptions) => imageCompression(file, { maxSizeMB: o.maxSizeMB, maxWidthOrHeight: o.maxWidthOrHeight, onProgress: o.onProgress });
```

(`imageCompression` is from your own `browser-image-compression` dependency; CoreKit ships no compressor.)

---

## G. Styling

| Variable | Default | Used for |
|---|---|---|
| `--ck-upload-accent` | `--ck-control-focus-border-color` → `--color-primary` → `#0558a9` | Accent / drag highlight |
| `--ck-upload-accent-bg` | `--ck-control-dropdown-hover-bg` → `#f2f6fb` | Accent background |
| `--ck-upload-border-color` | `--input-border-color` → `#e2e8f0` | Borders |
| `--ck-upload-zone-bg`, `--ck-upload-zone-padding`, `--ck-upload-zone-font-size`, `--ck-upload-zone-icon-size` | — | Drop zone |
| `--ck-upload-zone-min-height` | `128px` | Drop zone height |
| `--ck-upload-avatar-size` | `72px` | Avatar diameter (font scales 0.36×) |
| `--ck-upload-image-width` / `-height` | `240px` / `150px` | Legacy image layout |
| `--ck-upload-box-height` | — | `box` view single preview |
| `--ck-upload-tile-size` | — | `box` grid tile size |
| `--ck-upload-icon-size` | `64px` (source comment) | `tile` view |
| `--ck-upload-tile-bg`, `-tile-fit`, `-tile-height`, `-tile-width`, `-tile-img-padding`, `-tile-veil` | — | Tile variants |
| `--ck-upload-gallery-gap`, `--ck-upload-gallery-tile-size` | — | Gallery strip |
| `--ck-upload-muted-color` | — | Secondary text |

Accessibility: drop zone has `aria-label` ("Label: choose or drop a file"), `aria-describedby` (hint), `aria-disabled`; progress items expose `aria-valuenow`; avatar/tile/image buttons have change/remove labels; inline errors use `role="alert"`; gallery tiles reorder with Alt + ←/→.

---

## H. Technical behaviour

- **Queue**: files upload sequentially (`queue` + `busy`). In single mode a new pick unsubscribes the previous request but keeps showing the old stored file until the new one succeeds.
- **Progress**: derived from `HttpEventType.UploadProgress` events; with compression the first 35% is reserved for compression.
- **Response handling**: `isSuccess === false` / `IsSuccess === false` bodies fail the item; a response with no resolvable path fails with "Upload succeeded but no file path was returned."
- **Object URLs** for previews are revoked on remove/replace/destroy and immediately after upload when `showFileList` is false or a gallery is used.
- **writeValue** accepts paths and `File`s (arrays when `multiple`), cancels any running upload, and clears the inline message.
- **Window drag**: with `isActiveTab` the control listens to `document:dragenter/dragleave/drop` to highlight itself.
- `StorageService` and `ToastService` are injected **optionally**; both are provided by `CkControlsModule`.
- Uses `URL.createObjectURL`, `File`, `DataTransfer` — browser only; SSR support is **Unverified**.
- Security: `blockedExtensions` is a client-side convenience, not a security control. Always validate type, size and content on the server.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| "Upload is not configured for this field." | No handler, config, or `StorageService` | Provide `CK_UPLOAD_CONFIG` or `[uploadHandler]`, or import `CkControlsModule.forRoot` + `HttpClientModule` |
| Value is the file name, expected a URL | Stored value is the *path* | Use `resolveUrl` to display; store paths |
| `Upload succeeded but no file path was returned.` | Response shape not recognised | Set `resolvePath` |
| No progress bar | Handler doesn't use `reportProgress: true, observe: 'events'` | Return HttpEvents |
| `.js` / `.php` rejected | Default blocked extensions | `[blockedExtensions]="[]"` (understand the risk) |
| Image preview broken | `resolveUrl` missing for relative paths | Provide `resolveUrl` |
| Gallery shows nothing | `gallery` must be an array (even empty) | Bind `[]` |
| Error appears twice | `errorDisplay="both"` | Choose `inline` or `toast` |

### Suggested tests

1. Selecting a disallowed type emits `error` with `type: 'fileType'` and does not upload.
2. A successful handler response writes the resolved path to the form control.
3. `required` makes an empty control invalid after touch.
4. `mode="local"` writes the `File` object.
5. `multiple` uploads two files sequentially and emits two `uploadComplete`.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
