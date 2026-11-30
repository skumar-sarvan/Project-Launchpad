import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { Guard, summarise, type ProposedFile } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';

let guard: Guard;
before(() => {
  guard = new Guard(new Knowledge(SKILL_DIR));
});

const errors = (files: ProposedFile[]) => guard.check(files).filter((f) => f.level === 'error').map((f) => f.message);

describe('guard', () => {
  it('passes a clean page', () => {
    const files: ProposedFile[] = [
      { path: 'src/app/x/x.component.ts', content: "@Component({ imports: [ReactiveFormsModule, CkControlsModule] }) export class X {}" },
      { path: 'src/app/x/x.component.html', content: '<form [formGroup]="f"><ck-input formControlName="a" label="A" [hasMargin]="false"></ck-input><ck-button text="Save"></ck-button></form>' },
      { path: 'src/app/x/x.component.scss', content: '.a { color: var(--bs-body-color); }' },
    ];
    assert.deepEqual(summarise(guard.check(files)), { errors: 0, warnings: 0 });
  });

  it('rejects raw form controls and buttons', () => {
    const e = errors([{ path: 'src/app/a.html', content: '<input type="text"><select></select><textarea></textarea><button>Go</button>' }]);
    assert.equal(e.filter((m) => m.startsWith('Raw')).length, 4);
  });

  it('rejects a CK selector that does not exist', () => {
    assert.ok(errors([{ path: 'src/app/a.html', content: '<ck-select label="x"></ck-select>' }]).some((m) => m.includes('ck-select')));
  });

  it('warns, but does not fail, on an input the wiki does not list', () => {
    const findings = guard.check([{ path: 'src/app/a.html', content: '<ck-input formControlName="a" fooBar="1"></ck-input>' }]);
    assert.ok(findings.some((f) => f.level === 'warn' && f.message.includes('fooBar')));
    assert.ok(!findings.some((f) => f.level === 'error'));
  });

  it('rejects a template that uses a directive its component does not import', () => {
    const e = errors([
      { path: 'src/app/a.component.ts', content: '@Component({ imports: [CkControlsModule] }) class A {}' },
      { path: 'src/app/a.component.html', content: '<a routerLink="/x">x</a><p>{{ d | date }}</p>' },
    ]);
    assert.ok(e.some((m) => m.includes('RouterLink')));
    assert.ok(e.some((m) => m.includes('DatePipe')));
  });

  it('reads the component imports from the project when only the template is proposed', () => {
    const files = [{ path: 'src/app/a.component.html', content: '<a routerLink="/x">x</a>' }];
    const read = (rel: string) => (rel === 'src/app/a.component.ts' ? '@Component({ imports: [RouterLink] }) class A {}' : null);
    assert.equal(guard.check(files, read).filter((f) => f.level === 'error').length, 0);
  });

  it('checks inline templates and styles too', () => {
    const e = errors([{ path: 'src/app/a.component.ts', content: "@Component({ imports: [], template: `<input>`, styles: [`.a{color:#f00}`] }) class A {}" }]);
    assert.ok(e.some((m) => m.startsWith('Raw <input>')));
    assert.ok(e.some((m) => m.includes('raw colour')));
  });

  it('rejects raw colours and fonts, and warns on pixel spacing and unknown variables', () => {
    const findings = guard.check([{ path: 'src/app/a.scss', content: '.a { color: #ff0000; font-family: Arial; padding: 12px; background: var(--brand); }' }]);
    assert.equal(findings.filter((f) => f.level === 'error').length, 2);
    assert.equal(findings.filter((f) => f.level === 'warn').length, 2);
  });

  it('rejects non-CK UI libraries, a component using HttpClient, and protected files', () => {
    const e = errors([
      { path: 'src/app/a.component.ts', content: "import { MatButton } from '@angular/material/button'; import { HttpClient } from '@angular/common/http';" },
      { path: 'src/styles/_tokens.generated.scss', content: '.a{}' },
      { path: 'package.json', content: '{}' },
    ]);
    assert.ok(e.some((m) => m.includes('non-CK UI library')));
    assert.ok(e.some((m) => m.includes('HttpClient')));
    assert.equal(e.filter((m) => m.startsWith('Cannot write')).length, 2);
  });
});
