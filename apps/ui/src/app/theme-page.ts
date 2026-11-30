import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Workspace } from './workspace';

/**
 * A reserved place for the theme wizard (brand colours, fonts and logos).
 * Nothing here changes a project yet. It says what is coming so the menu entry is not a mystery.
 */
@Component({
  selector: 'app-theme-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lp-page" aria-labelledby="theme-title">
      <h1 id="theme-title" class="h3 mb-1">Theme wizard <span class="badge text-bg-info align-middle fs-6">Coming soon</span></h1>
      <p class="text-secondary mb-3">A guided way to set up the look of a project: colours, fonts, logo and spacing, saved as the project's theme.</p>

      <div class="card card-body mb-3">
        <div class="fw-semibold mb-2">What it will do</div>
        <ol class="mb-0 vstack gap-1">
          <li>Start from a brand: logo, main colour and a font.</li>
          <li>Show the CK controls in your colours as you choose, before anything is saved.</li>
          <li>Write the theme into the project and keep it in step with the brand.</li>
          <li>Let the assistant use the theme when it builds pages.</li>
        </ol>
      </div>

      <div class="alert alert-secondary" role="note">
        This screen is a placeholder. Nothing here changes your project yet. Launchpad's other tools carry on as normal.
      </div>

      @if (ws.project()) {
        <button type="button" class="btn btn-outline-primary" (click)="ws.go('build')">Back to building</button>
      } @else {
        <button type="button" class="btn btn-outline-primary" (click)="ws.go('home')">Back to Home</button>
      }
    </section>
  `,
})
export class ThemePage {
  protected readonly ws = inject(Workspace);
}
