import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { CkDialogService } from '@ck-core/ck-controls';

/** A page implements this to say whether leaving would lose work. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Asks before leaving a page with unsaved changes.
 * Uses beforeUnloadAsync (not beforeUnload) so the guard gets a promise it can return.
 * Note: this is a dialog only. It does not stop the browser tab from closing.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (page) => {
  if (!page.hasUnsavedChanges()) {
    return true;
  }
  return inject(CkDialogService).beforeUnloadAsync('You have unsaved changes. Leave without saving?', {
    buttonName: 'Leave',
    closeButtonName: 'Stay',
  });
};
