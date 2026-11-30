import { ChangeDetectionStrategy, Component, input, OnInit, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ANGULAR_CHOICES, projectNameProblem, versionProblem } from './setup-state';

/** Two questions: what to call the project, and which Angular version. */
@Component({
  selector: 'app-create-form',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="vstack gap-3" (ngSubmit)="submit()">
      <div>
        <label class="form-label fw-semibold" for="project-name">What should the project be called?</label>
        <input id="project-name" name="name" class="form-control" type="text" autocomplete="off" spellcheck="false" [(ngModel)]="name" [class.is-invalid]="touched && !!nameProblem()" />
        @if (touched && nameProblem()) {
          <div class="invalid-feedback d-block">{{ nameProblem() }}</div>
        } @else {
          <div class="form-text">
            @if (inSubfolder()) {
              A new folder with this name is made inside the folder you chose.
            } @else {
              This becomes the project's name in package.json.
            }
          </div>
        }
      </div>

      <div>
        <label class="form-label fw-semibold" for="angular-version">Which Angular version do you need?</label>
        <select id="angular-version" name="version" class="form-select" [(ngModel)]="choice">
          @for (c of choices; track c.value) {
            <option [value]="c.value">{{ c.label }}</option>
          }
          <option value="other">Another version…</option>
        </select>
        @if (choice === 'other') {
          <input class="form-control mt-2" name="other" type="text" autocomplete="off" aria-label="Angular version" placeholder="For example 21.2" [(ngModel)]="other" [class.is-invalid]="touched && !!otherProblem()" />
          @if (touched && otherProblem()) {
            <div class="invalid-feedback d-block">{{ otherProblem() }}</div>
          }
        }
        @if (version() !== recommended()) {
          <div class="alert alert-warning mt-2 mb-0 py-2" role="note">
            The CK controls, and the pages Launchpad writes, are made for Angular {{ recommended() }}. Another version may need fixes by hand.
          </div>
        } @else {
          <div class="form-text">Angular {{ recommended() }} is the version the CK controls are made for.</div>
        }
      </div>

      <div class="text-secondary small">
        Launchpad will create the project, install it, add the CK controls and check that it builds. This takes a few minutes. You can keep this page open.
      </div>

      <div class="d-flex justify-content-end">
        <button type="submit" class="btn btn-primary btn-lg" [disabled]="busy()">Create the project</button>
      </div>
    </form>
  `,
})
export class CreateForm implements OnInit {
  readonly defaultName = input.required<string>();
  readonly recommended = input('22.3');
  readonly inSubfolder = input(false);
  readonly busy = input(false);
  readonly create = output<{ name: string; angularVersion: string }>();

  protected readonly choices = ANGULAR_CHOICES;
  protected name = '';
  protected choice = '22.3';
  protected other = '';
  protected touched = false;

  ngOnInit(): void {
    this.name = this.defaultName();
    this.choice = this.recommended();
  }

  protected version(): string {
    return this.choice === 'other' ? this.other.trim() : this.choice;
  }

  protected nameProblem(): string | null {
    return projectNameProblem(this.name);
  }

  protected otherProblem(): string | null {
    return this.choice === 'other' ? versionProblem(this.other) : null;
  }

  protected submit(): void {
    this.touched = true;
    if (this.nameProblem() || this.otherProblem()) return;
    this.create.emit({ name: this.name.trim(), angularVersion: this.version() });
  }
}
