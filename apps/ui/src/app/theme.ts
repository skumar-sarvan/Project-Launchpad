import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  DEFAULT_THEME,
  FONT_PAIRS,
  type LogoSlot,
  RAMP_STEPS,
  type Theme,
  adjustmentNotes,
  contrastRows,
  derive,
  fontPair,
  inkOn,
  normaliseHex,
  ramp,
} from '../../../shared/theme-core';
import { ApiService } from './core/api.service';
import { buildDiff } from './core/diff';
import { Icon } from './icon';
import { Store } from './store';

interface ThemeState {
  theme: Theme;
  saved: boolean;
  found: { primary: string | null; font: string | null; from: string[] };
  styles: { path: string | null; scss: boolean; imported: boolean };
  logos: Record<LogoSlot, boolean>;
  brandUrl: string;
}

interface PlannedFile {
  path: string;
  action: 'create' | 'update' | 'unchanged';
  content: string;
  encoding: 'utf8' | 'base64';
  existing: string | null;
  note?: string;
}

interface Plan {
  files: PlannedFile[];
  fonts: { packages: string[]; imports: string[] };
  problems: string[];
}

interface Upload {
  filename: string;
  data: string;
  dataUrl: string;
  kb: number;
}

type Step = 0 | 1 | 2 | 3;
type Use = 'primary' | 'secondary' | 'accent' | 'surface' | 'radius' | 'density' | 'type' | 'logo' | '';

const SLOT_LABEL: Record<LogoSlot, string> = { light: 'Logo for light backgrounds', dark: 'Logo for dark backgrounds', icon: 'Icon (square)' };
const SLOT_HELP: Record<LogoSlot, string> = {
  light: 'Saved as src/assets/brand/logo.(svg, png or webp).',
  dark: 'Optional. The light logo is used if this is empty.',
  icon: 'Favicon and app icon. SVG, PNG or ICO, at least 256 × 256.',
};

/** The theme wizard: brand colours, shape and type, logos, then a reviewed and undoable write of a few fixed files. */
@Component({
  selector: 'lp-theme',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .sub {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 48px;
      padding: 0 20px;
      border-bottom: 1px solid var(--line);
      background: var(--panel);
    }
    .work {
      display: grid;
      grid-template-columns: 480px minmax(0, 1fr);
      height: calc(100vh - 52px - 48px);
    }
    .side {
      display: flex;
      flex-direction: column;
      min-height: 0;
      border-right: 1px solid var(--line);
      background: var(--panel);
    }
    .tabs {
      display: flex;
      padding: 0 8px;
      border-bottom: 1px solid var(--line);
    }
    .tab {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: none;
      color: var(--muted);
    }
    .tab .n {
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--soft);
      font-size: 11px;
    }
    .tab.on {
      border-bottom-color: var(--accent);
      color: var(--ink);
      font-weight: 600;
    }
    .tab.on .n {
      background: var(--accent);
      color: var(--accent-ink);
    }
    .pane {
      flex: 1;
      overflow: auto;
      padding: 18px 20px 28px;
    }
    .pane h2 {
      margin: 0 0 2px;
      font-size: 17px;
    }
    .lead {
      margin: 0 0 16px;
      color: var(--muted);
    }
    .lab {
      margin: 22px 0 8px;
      color: var(--muted);
      font-size: 12px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .group {
      margin-bottom: 10px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      transition: border-color 0.12s, box-shadow 0.12s;
    }
    .group:hover,
    .group:focus-within {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
    }
    .grow {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .grow .hint {
      margin-left: auto;
      color: var(--muted);
      font-size: 12px;
    }
    .t {
      font-weight: 600;
    }
    input[type='color'] {
      width: 38px;
      height: 34px;
      padding: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: none;
      cursor: pointer;
    }
    .hex {
      width: 100px;
      padding: 6px 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      font: 13px ui-monospace, Consolas, monospace;
    }
    .hex.bad {
      border-color: var(--bad);
    }
    .ramp {
      display: flex;
      height: 26px;
      margin-top: 10px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .ramp span {
      display: grid;
      flex: 1;
      place-items: center;
      font-size: 10px;
    }
    .seg {
      display: inline-flex;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .seg button {
      padding: 5px 12px;
      border: 0;
      border-right: 1px solid var(--line);
      background: var(--panel);
      color: var(--muted);
    }
    .seg button:last-child {
      border-right: 0;
    }
    .seg button.on {
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .seg button:disabled {
      opacity: 0.4;
    }
    .pairs {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .pair {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      text-align: start;
    }
    .pair.on {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .pair .ag {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 8px;
      background: var(--soft);
      font-size: 20px;
      line-height: 1;
    }
    .drop {
      display: grid;
      gap: 4px;
      place-items: center;
      padding: 20px;
      border: 1.5px dashed var(--line);
      border-radius: 10px;
      background: var(--soft);
      color: var(--muted);
      text-align: center;
      cursor: pointer;
    }
    .drop:hover,
    .drop.over {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .drop.has {
      border-style: solid;
      background: var(--panel);
    }
    .drop img {
      max-width: 100%;
      max-height: 56px;
    }
    table.c {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    table.c th,
    table.c td {
      padding: 7px 6px;
      border-bottom: 1px solid var(--line);
      text-align: start;
    }
    table.c th {
      color: var(--muted);
      font-size: 12px;
      font-weight: 500;
    }
    .sw {
      display: inline-grid;
      place-items: center;
      width: 34px;
      height: 22px;
      border: 1px solid var(--line);
      border-radius: 5px;
      font-size: 11px;
      font-weight: 700;
    }
    .file {
      margin-bottom: 10px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 10px;
    }
    .fh {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 8px 12px;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: var(--soft);
      text-align: start;
    }
    .fh.closed {
      border-bottom: 0;
    }
    .diff {
      max-height: 200px;
      overflow: auto;
      font: 12px/1.6 ui-monospace, 'Cascadia Code', Consolas, monospace;
    }
    .diff div {
      min-width: max-content;
      padding: 0 12px;
      white-space: pre;
    }
    .diff .add {
      background: var(--add);
    }
    .diff .del {
      background: var(--del);
    }
    .diff .gap {
      color: var(--muted);
      background: var(--soft);
      font-style: italic;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 20px;
      border-top: 1px solid var(--line);
      background: var(--panel);
    }
    .row2 {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .sm {
      font-size: 12px;
    }
    code.pill {
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--soft);
    }

    /* ---- the preview ---- */
    .stage {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
    }
    .pbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      border-bottom: 1px solid var(--line);
      background: var(--panel);
    }
    .pscroll {
      display: grid;
      flex: 1;
      align-items: start;
      justify-items: center;
      padding: 24px;
      overflow: auto;
      background: var(--soft);
    }
    .device {
      width: 100%;
      max-width: 980px;
      transition: max-width 0.2s;
    }
    .device.mobile {
      max-width: 390px;
    }
    .dev-label {
      margin: 0 0 6px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    .pv {
      overflow: hidden;
      border: 1px solid var(--bd);
      border-radius: 12px;
      background: var(--bg);
      box-shadow: var(--shadow);
      color: var(--tx);
      font-family: var(--bf);
    }
    .pv h1,
    .pv h3,
    .pv .hd {
      font-family: var(--hf);
    }
    .pv .hdr {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px var(--pad);
      background: var(--p);
      color: var(--pi);
    }
    .pv .hdr .lg {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      overflow: hidden;
      border-radius: var(--r);
      background: rgb(255 255 255 / 0.2);
      font-size: 12px;
      font-weight: 700;
    }
    .pv .hdr .lg img {
      max-width: 100%;
      max-height: 100%;
    }
    .pv .layout {
      display: grid;
      grid-template-columns: 170px 1fr;
      min-height: 420px;
    }
    .device.mobile .pv .layout {
      grid-template-columns: 1fr;
    }
    .device.mobile .pv .nav {
      display: none;
    }
    .pv .nav {
      padding: var(--pad) 10px;
      border-right: 1px solid var(--bd);
      background: var(--sf);
    }
    .pv .nav a {
      display: block;
      padding: 7px 10px;
      border-radius: var(--r);
      color: var(--tx);
    }
    .pv .nav a.on {
      background: color-mix(in srgb, var(--p) 14%, transparent);
      color: var(--lk);
      font-weight: 600;
    }
    .pv .main {
      display: grid;
      align-content: start;
      gap: var(--pad);
      padding: calc(var(--pad) * 1.4);
    }
    .pv h1 {
      margin: 0;
      font-size: 22px;
    }
    .pv .mu {
      color: var(--mu);
    }
    .pv .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .pv .b {
      padding: 8px 14px;
      border: 1px solid var(--p);
      border-radius: var(--r);
      background: var(--p);
      color: var(--pi);
      font-family: var(--bf);
    }
    .pv .b.s {
      border-color: var(--s);
      background: var(--s);
      color: var(--si);
    }
    .pv .b.o {
      background: transparent;
      color: var(--lk);
    }
    .pv .b.a {
      border-color: var(--a);
      background: var(--a);
      color: var(--ai);
    }
    .pv .card2 {
      padding: var(--pad);
      border: 1px solid var(--bd);
      border-radius: calc(var(--r) * 1.4);
      background: var(--bg);
    }
    .pv label {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .pv .in {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--bd);
      border-radius: var(--r);
      background: var(--bg);
      color: var(--tx);
      font-family: var(--bf);
    }
    .pv .in.f {
      border-color: var(--p);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--p) 30%, transparent);
    }
    .pv a.l {
      color: var(--lk);
      text-decoration: underline;
    }
    .pv .al {
      padding: 9px 12px;
      border: 1px solid;
      border-radius: var(--r);
    }
    .pv .al.i {
      border-color: color-mix(in srgb, var(--p) 35%, var(--bg));
      background: color-mix(in srgb, var(--p) 10%, var(--bg));
    }
    .pv .al.ok {
      border-color: color-mix(in srgb, var(--ok) 35%, var(--bg));
      background: color-mix(in srgb, var(--ok) 10%, var(--bg));
    }
    .pv .al.wr {
      border-color: color-mix(in srgb, var(--wr) 35%, var(--bg));
      background: color-mix(in srgb, var(--wr) 10%, var(--bg));
    }
    .pv .al.er {
      border-color: color-mix(in srgb, var(--er) 35%, var(--bg));
      background: color-mix(in srgb, var(--er) 10%, var(--bg));
    }
    .pv .bd {
      display: inline-block;
      padding: 1px 9px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--p) 14%, transparent);
      color: var(--lk);
      font-size: 12px;
    }
    .pv table {
      width: 100%;
      border-collapse: collapse;
    }
    .pv th,
    .pv td {
      padding: 8px 10px;
      border-bottom: 1px solid var(--bd);
      text-align: start;
    }
    .pv th {
      background: var(--sf);
      color: var(--mu);
      font-size: 12px;
      font-weight: 600;
    }
    .pv .cols {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--pad);
    }
    .device.mobile .pv .cols {
      grid-template-columns: 1fr;
    }
    /* Hovering a setting outlines the parts of the page it changes. */
    .stage[data-hl='primary'] .pv [data-u~='primary'],
    .stage[data-hl='secondary'] .pv [data-u~='secondary'],
    .stage[data-hl='accent'] .pv [data-u~='accent'],
    .stage[data-hl='surface'] .pv [data-u~='surface'],
    .stage[data-hl='radius'] .pv [data-u~='radius'],
    .stage[data-hl='density'] .pv [data-u~='density'],
    .stage[data-hl='type'] .pv [data-u~='type'],
    .stage[data-hl='logo'] .pv [data-u~='logo'] {
      outline: 2px solid #ec4899;
      outline-offset: 2px;
      animation: lp-hit 1s ease-in-out infinite;
    }
    @keyframes lp-hit {
      50% {
        outline-color: rgb(236 72 153 / 0.25);
      }
    }
    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 40;
      max-width: 380px;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--ink);
      color: var(--bg);
    }
    @media (max-width: 1000px) {
      .work {
        grid-template-columns: 1fr;
        height: auto;
      }
      .side {
        border-right: 0;
      }
    }
  `,
  template: `
    <div class="sub">
      <button type="button" class="btn" (click)="back()"><lp-icon name="back" /> Pages</button>
      <b>Theme</b>
      <span class="tag" [class.w]="status() === 'draft'" [class.g]="status() !== 'draft'">
        {{ status() === 'draft' ? 'Draft · nothing written yet' : status() === 'saved' ? 'Saved in this project' : 'Applied · ' + (applied()?.written?.length ?? 0) + ' files written' }}
      </span>
      <span class="sp"></span>
      <button type="button" class="btn ghost sm" (click)="reset()">Reset to what the project has</button>
      <button type="button" class="btn pri" (click)="go(3)">Review and apply →</button>
    </div>

    @if (error()) {
      <div class="notice bad" role="alert" style="margin: 10px 20px 0">{{ error() }}</div>
    }

    <div class="work">
      <!-- ================= the settings ================= -->
      <aside class="side">
        <div class="tabs" role="tablist">
          @for (t of tabs; track t.i) {
            <button type="button" role="tab" class="tab" [class.on]="step() === t.i" [attr.aria-selected]="step() === t.i" (click)="go(t.i)">
              <span class="n">{{ t.i + 1 }}</span> {{ t.label }}
            </button>
          }
        </div>

        <!-- 1. Colours -->
        @if (step() === 0) {
          <div class="pane">
            <h2>Brand colours</h2>
            <p class="lead">Pick three colours. Launchpad builds the light and dark palettes and checks they are readable.</p>

            @if (state()?.found; as f) {
              @if (f.primary || f.font) {
                <div class="notice" style="margin-bottom: 12px">
                  <span><b>Found in this project:</b> {{ f.from.join(', ') }}.</span>
                  <span class="sp"></span>
                  <button type="button" class="btn sm" (click)="useFound()">Use these</button>
                </div>
              }
            }

            <div class="notice" style="margin-bottom: 16px; flex-wrap: wrap">
              <span>Get the colours from your API.</span>
              <span class="sp"></span>
              <button type="button" class="btn sm" [disabled]="fetching()" (click)="fetchBrand()">{{ fetching() ? 'Fetching…' : 'Fetch colours' }}</button>
              <input class="hex" style="width: 100%" aria-label="Address of the brand settings" placeholder="https://api.example.com/brand-settings" [ngModel]="brandUrl()" (ngModelChange)="brandUrl.set($event)" />
            </div>

            @for (c of colours; track c.key) {
              <div class="group" (mouseenter)="hl.set(c.key)" (mouseleave)="hl.set('')" (focusin)="hl.set(c.key)" (focusout)="hl.set('')">
                <div class="grow"><label class="t" [for]="'h-' + c.key">{{ c.label }}</label><span class="hint">{{ c.hint }}</span></div>
                <div class="grow" style="margin-top: 8px">
                  <input type="color" [attr.aria-label]="c.label + ' colour picker'" [value]="theme().colours[c.key]" (input)="setColour(c.key, $any($event.target).value)" />
                  <input class="hex" [id]="'h-' + c.key" maxlength="7" [class.bad]="hexBad()[c.key]" [ngModel]="theme().colours[c.key]" (ngModelChange)="typeColour(c.key, $event)" />
                  @if (c.key === 'primary') { <span class="tag">{{ colourName() }}</span> }
                </div>
                <div class="ramp" aria-hidden="true">
                  @for (s of ramps()[c.key]; track $index) { <span [style.background]="s" [style.color]="ink(s)">{{ steps500[$index] }}</span> }
                </div>
              </div>
            }

            <div class="lab">Surfaces and text</div>
            <div class="group" (mouseenter)="hl.set('surface')" (mouseleave)="hl.set('')">
              <div class="t">Tint greys with the brand colour</div>
              <div class="seg" style="margin-top: 8px">
                @for (o of tints; track o.v) { <button type="button" [class.on]="theme().tint === o.v" (click)="patch({ tint: o.v })">{{ o.label }}</button> }
              </div>
              <p class="muted sm" style="margin: 8px 0 0">Backgrounds, borders and muted text get a hint of the primary hue, so the app feels designed, not generic.</p>
            </div>
            <div class="group">
              <div class="t">Dark mode</div>
              <div class="seg" style="margin-top: 8px">
                <button type="button" [class.on]="theme().darkMode === 'auto'" (click)="patch({ darkMode: 'auto' })">Generate from the brand</button>
                <button type="button" [class.on]="theme().darkMode === 'off'" (click)="patch({ darkMode: 'off' })">Light only</button>
              </div>
            </div>

            <div class="lab">Status colours</div>
            <p class="muted sm" style="margin: 0">Success, warning and danger stay standard so people recognise them. They are only adjusted if they fail contrast.</p>
          </div>
        }

        <!-- 2. Shape and type -->
        @if (step() === 1) {
          <div class="pane">
            <h2>Shape and type</h2>
            <p class="lead">How rounded, how roomy, and which fonts.</p>
            <div class="group" (mouseenter)="hl.set('radius')" (mouseleave)="hl.set('')">
              <div class="grow"><span class="t">Corners</span><span class="hint">{{ theme().shape.radius }} px</span></div>
              <div class="seg" style="margin-top: 8px">
                @for (o of corners; track o.v) { <button type="button" [class.on]="theme().shape.radius === o.v" (click)="setShape({ radius: o.v })">{{ o.label }}</button> }
              </div>
            </div>
            <div class="group" (mouseenter)="hl.set('density')" (mouseleave)="hl.set('')">
              <div class="t">Spacing</div>
              <div class="seg" style="margin-top: 8px">
                @for (o of densities; track o.v) { <button type="button" [class.on]="theme().shape.spacing === o.v" (click)="setShape({ spacing: o.v })">{{ o.label }}</button> }
              </div>
            </div>

            <div class="lab">Fonts</div>
            <div class="pairs" (mouseenter)="hl.set('type')" (mouseleave)="hl.set('')">
              @for (p of pairs; track p.id) {
                <button type="button" class="pair" [class.on]="theme().type.pair === p.id" (click)="setType({ pair: p.id })">
                  <span class="ag" [style.font-family]="p.heading">Aa</span>
                  <span><b>{{ p.name }}</b><br /><span class="muted sm">{{ p.sub }}</span></span>
                </button>
              }
            </div>
            <div class="notice" style="margin-top: 10px">
              <span>Fonts are added to the project as packages (<code class="pill">&#64;fontsource/…</code>), not loaded from a third party. The preview uses a similar font if one is not installed on this computer.</span>
            </div>
            <div class="group" style="margin-top: 12px" (mouseenter)="hl.set('type')" (mouseleave)="hl.set('')">
              <div class="t">Heading weight</div>
              <div class="seg" style="margin-top: 8px">
                @for (o of weights; track o.v) { <button type="button" [class.on]="theme().type.headingWeight === o.v" (click)="setType({ headingWeight: o.v })">{{ o.label }}</button> }
              </div>
            </div>
          </div>
        }

        <!-- 3. Logos -->
        @if (step() === 2) {
          <div class="pane">
            <h2>Logos</h2>
            <p class="lead">Used in the header, sign-in page and browser tab. SVG, PNG, WebP or ICO, up to 1 MB each.</p>
            @for (slot of slots; track slot) {
              <div class="group" (mouseenter)="hl.set('logo')" (mouseleave)="hl.set('')">
                <div class="t">{{ labels[slot] }}</div>
                <div class="drop" style="margin-top: 8px" [class.has]="!!uploads()[slot]" [class.over]="over() === slot" tabindex="0" role="button" [attr.aria-label]="'Choose a file for: ' + labels[slot]"
                  (click)="file.click()" (keydown.enter)="file.click()" (dragover)="$event.preventDefault(); over.set(slot)" (dragleave)="over.set(null)" (drop)="onDrop($event, slot)">
                  @if (uploads()[slot]; as u) {
                    <img [src]="u.dataUrl" alt="" />
                    <span class="sm">{{ u.filename }} · {{ u.kb }} KB</span>
                    <span class="sm"><u>Replace</u></span>
                  } @else {
                    <b>Drop a file or click to choose</b>
                    <span class="sm">{{ help[slot] }}</span>
                    @if (state()?.logos?.[slot]) { <span class="sm">A file is already in the project: {{ theme().logos[slot] }}</span> }
                  }
                </div>
                <input #file type="file" class="sr" accept=".svg,.png,.webp,.ico,image/svg+xml,image/png,image/webp,image/x-icon" (change)="onPick($event, slot)" />
                @if (uploads()[slot]) { <button type="button" class="btn sm ghost" style="margin-top: 6px" (click)="removeUpload(slot)">Remove</button> }
              </div>
            }
            <div class="group">
              <div class="t">No logo yet?</div>
              <div class="row2" style="margin-top: 8px">
                <input class="hex" style="width: 90px" aria-label="Initials" maxlength="3" [ngModel]="theme().initials" (ngModelChange)="patch({ initials: ($event || '').toUpperCase() })" />
                <span class="muted sm">Initials are drawn on the primary colour until you add a logo.</span>
              </div>
            </div>
          </div>
        }

        <!-- 4. Review -->
        @if (step() === 3) {
          <div class="pane">
            <h2>Review and apply</h2>
            <p class="lead">Checks first, then the files. Nothing is written until you press Apply.</p>

            <div class="lab" style="margin-top: 0">Readability (WCAG)</div>
            <table class="c">
              <tr><th>Pair</th><th>Light</th><th>Dark</th></tr>
              @for (r of rows(); track r.label) {
                <tr>
                  <td>{{ r.label }}<div class="muted" style="font-size: 11px">needs {{ r.need }}:1</div></td>
                  <td><span class="sw" [style.background]="r.light.background" [style.color]="r.light.foreground">Aa</span> {{ r.light.ratio.toFixed(1) }}:1 <span class="tag" [class.g]="r.light.pass" [class.b]="!r.light.pass">{{ r.light.pass ? 'AA' : 'Fail' }}</span></td>
                  <td>
                    @if (r.dark; as d) {
                      <span class="sw" [style.background]="d.background" [style.color]="d.foreground">Aa</span> {{ d.ratio.toFixed(1) }}:1 <span class="tag" [class.g]="d.pass" [class.b]="!d.pass">{{ d.pass ? 'AA' : 'Fail' }}</span>
                    } @else { <span class="muted">off</span> }
                  </td>
                </tr>
              }
            </table>
            <div style="margin-top: 8px">
              @for (n of notes(); track n) { <div class="notice warn" style="margin-bottom: 6px">{{ n }}</div> }
              @if (!notes().length && allPass()) { <div class="notice" style="background: var(--ok-soft)">Everything passes WCAG AA in both modes.</div> }
            </div>

            <div class="lab">Files Launchpad will write</div>
            @if (planning()) {
              <div class="muted"><span class="spin"></span> Working out the files…</div>
            } @else if (plan(); as p) {
              @for (pr of p.problems; track pr) { <div class="notice bad" style="margin-bottom: 8px">{{ pr }}</div> }
              @for (f of p.files; track f.path) {
                <div class="file">
                  <button type="button" class="fh" [class.closed]="!open().has(f.path)" (click)="toggleOpen(f.path)">
                    <span class="tag" [class.g]="f.action === 'create'" [class.a]="f.action === 'update'">{{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'same' }}</span>
                    <b>{{ name(f.path) }}</b><code class="muted">{{ dir(f.path) }}</code>
                  </button>
                  @if (open().has(f.path)) {
                    @if (f.note) { <div class="muted sm" style="padding: 6px 12px">{{ f.note }}</div> }
                    @if (f.encoding === 'base64') {
                      <div class="muted sm" style="padding: 10px 12px">A picture. It is saved as it is.</div>
                    } @else {
                      <div class="diff">
                        @for (r of diffOf(f); track $index) {
                          <div [class]="r.type">{{ r.type === 'add' ? '+ ' : r.type === 'del' ? '− ' : r.type === 'gap' ? '' : '  ' }}{{ r.text }}</div>
                        }
                      </div>
                    }
                  }
                </div>
              }
              @if (p.fonts.packages.length) {
                <div class="notice warn" style="margin-top: 8px; display: block">
                  <b>Fonts to install.</b> Run <code class="pill">npm install {{ p.fonts.packages.join(' ') }}</code> in the project, then add these to your styles:
                  <div class="diff" style="margin-top: 6px">@for (i of p.fonts.imports; track i) { <div>&#64;import '{{ i }}';</div> }</div>
                </div>
              }
              @if (state()?.styles?.path) {
                <label class="row2 sm" style="margin-top: 8px">
                  <input type="checkbox" [checked]="includeStyles()" (change)="toggleStyles()" />
                  Add the one line to <code class="pill">{{ state()!.styles.path }}</code> so the app loads the theme
                </label>
              } @else {
                <div class="notice warn" style="margin-top: 8px">No <code class="pill">src/styles.scss</code> or <code class="pill">src/styles.css</code> was found, so add the tokens file to your styles by hand.</div>
              }
            }
            <div class="notice" style="margin-top: 10px">
              <span>Only these files. Each is backed up first in <code class="pill">.launchpad/backups</code>, and the change appears in History so you can undo it. <b>package.json, angular.json and your components are never touched.</b></span>
            </div>

            @if (applied(); as a) {
              <div class="notice" style="margin-top: 12px; background: var(--ok-soft)">
                <span>✓ Applied. {{ a.written.length }} file{{ a.written.length === 1 ? '' : 's' }} written@if (a.skipped.length) { , {{ a.skipped.length }} skipped }.</span>
                <span class="sp"></span>
                <button type="button" class="btn sm" [disabled]="busy()" (click)="undo()">Undo</button>
              </div>
            }
            @if (undone()) {
              <div class="notice warn" style="margin-top: 12px">Undone. The project is as it was before.</div>
            }
          </div>
        }

        <div class="bar">
          <button type="button" class="btn" [disabled]="step() === 0" (click)="go(back1())">Back</button>
          <span class="sp"></span>
          <span class="muted sm">{{ step() === 3 ? 'Last step. Nothing is written until you apply.' : 'Step ' + (step() + 1) + ' of 4' }}</span>
          @if (step() < 3) {
            <button type="button" class="btn pri" (click)="go(next1())">Next</button>
          } @else {
            <button type="button" class="btn ok" [disabled]="busy() || planning() || !changing()" (click)="apply()">{{ busy() ? 'Applying…' : 'Apply theme' }}</button>
          }
        </div>
      </aside>

      <!-- ================= the live preview ================= -->
      <section class="stage" [attr.data-hl]="showUse() ? hl() : ''">
        <div class="pbar">
          <div class="seg" role="group" aria-label="Colour mode">
            <button type="button" [class.on]="mode() === 'light'" (click)="mode.set('light')"><lp-icon name="sun" [size]="14" /> Light</button>
            <button type="button" [class.on]="effectiveMode() === 'dark'" [disabled]="theme().darkMode === 'off'" (click)="mode.set('dark')"><lp-icon name="moon" [size]="14" /> Dark</button>
          </div>
          <div class="seg" role="group" aria-label="Screen size">
            <button type="button" [class.on]="device() === 'desktop'" (click)="device.set('desktop')">Desktop</button>
            <button type="button" [class.on]="device() === 'mobile'" (click)="device.set('mobile')">Phone</button>
          </div>
          <label class="row2 sm"><input type="checkbox" [checked]="showUse()" (change)="showUse.set(!showUse())" /> Show where a setting is used</label>
          <span class="sp"></span>
          <span class="muted sm">A sample page. Your real pages pick the theme up from the files.</span>
        </div>
        <div class="pscroll">
          <div class="device" [class.mobile]="device() === 'mobile'">
            <p class="dev-label">{{ device() === 'mobile' ? 'Phone, 390 px wide' : 'Desktop' }}</p>
            <div class="pv" [style]="vars()">
              <div class="hdr" data-u="primary logo">
                <span class="lg" data-u="logo">@if (uploads().light; as u) { <img [src]="u.dataUrl" alt="" /> } @else { {{ theme().initials }} }</span>
                <b class="hd" data-u="type">{{ store.project()?.name ?? 'Acme Portal' }}</b>
                <span class="sp"></span>
                <span style="opacity: 0.9">Sign out</span>
              </div>
              <div class="layout">
                <div class="nav" data-u="surface"><a class="on" data-u="primary">Dashboard</a><a>Customers</a><a>Orders</a><a>Reports</a></div>
                <div class="main">
                  <div><h1 data-u="type">Customers</h1><div class="mu" data-u="surface">Manage everyone you work with.</div></div>
                  <div class="row">
                    <button type="button" class="b" data-u="primary radius">Add customer</button>
                    <button type="button" class="b s" data-u="secondary radius">Import</button>
                    <button type="button" class="b o" data-u="primary radius">Export</button>
                    <button type="button" class="b a" data-u="accent radius">Upgrade</button>
                    <span class="bd" data-u="primary">12 new</span>
                  </div>
                  <div class="cols">
                    <div class="card2" data-u="surface radius density">
                      <h3 style="margin: 0 0 8px" data-u="type">Search</h3>
                      <label for="pv-email">Email</label>
                      <input id="pv-email" class="in f" data-u="primary radius" value="jo@acme.test" readonly />
                      <div class="mu" style="margin-top: 6px">The focus ring uses the primary colour.</div>
                      <p style="margin: 10px 0 0">Need help? <a class="l" data-u="primary">Read the guide</a></p>
                    </div>
                    <div class="card2" data-u="radius density" style="display: grid; gap: 8px">
                      <div class="al i" data-u="primary radius">Info: your trial ends in 5 days.</div>
                      <div class="al ok" data-u="radius">Saved. Changes are live.</div>
                      <div class="al wr" data-u="radius">Heads up: two records are incomplete.</div>
                      <div class="al er" data-u="radius">Could not reach the server.</div>
                    </div>
                  </div>
                  <div class="card2" data-u="radius density" style="padding: 0; overflow: hidden">
                    <table>
                      <thead><tr><th>Name</th><th>Plan</th><th>Status</th></tr></thead>
                      <tbody>
                        <tr><td>Jo Smith</td><td>Pro</td><td><span class="bd" data-u="primary">Active</span></td></tr>
                        <tr><td>Sam Lee</td><td>Starter</td><td><span class="bd" data-u="primary">Active</span></td></tr>
                        <tr><td>Alex Wu</td><td>Pro</td><td class="mu">Invited</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
    @if (toast()) { <div class="toast" role="status">{{ toast() }}</div> }
  `,
})
export class ThemeWizard implements OnInit {
  protected readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly tabs = [
    { i: 0 as Step, label: 'Colours' },
    { i: 1 as Step, label: 'Shape and type' },
    { i: 2 as Step, label: 'Logos' },
    { i: 3 as Step, label: 'Review' },
  ];
  protected readonly colours: { key: 'primary' | 'secondary' | 'accent'; label: string; hint: string }[] = [
    { key: 'primary', label: 'Primary', hint: 'Buttons, links, header, focus' },
    { key: 'secondary', label: 'Secondary', hint: 'Alternative actions, tags' },
    { key: 'accent', label: 'Accent', hint: 'Highlights, badges, charts' },
  ];
  protected readonly tints = [{ v: 0 as const, label: 'None' }, { v: 1 as const, label: 'Subtle' }, { v: 2 as const, label: 'Strong' }];
  protected readonly corners = [{ v: 2, label: 'Sharp' }, { v: 8, label: 'Soft' }, { v: 14, label: 'Round' }, { v: 24, label: 'Pill' }];
  protected readonly densities = [{ v: 10, label: 'Compact' }, { v: 16, label: 'Comfortable' }, { v: 24, label: 'Spacious' }];
  protected readonly weights = [{ v: 500, label: 'Medium' }, { v: 600, label: 'Semibold' }, { v: 700, label: 'Bold' }];
  protected readonly pairs = FONT_PAIRS;
  protected readonly slots: LogoSlot[] = ['light', 'dark', 'icon'];
  protected readonly labels = SLOT_LABEL;
  protected readonly help = SLOT_HELP;
  protected readonly steps500 = RAMP_STEPS;

  protected readonly state = signal<ThemeState | null>(null);
  protected readonly theme = signal<Theme>(DEFAULT_THEME);
  private baseline = JSON.stringify(DEFAULT_THEME);
  protected readonly step = signal<Step>(0);
  protected readonly mode = signal<'light' | 'dark'>('light');
  protected readonly device = signal<'desktop' | 'mobile'>('desktop');
  protected readonly showUse = signal(true);
  protected readonly hl = signal<Use>('');
  protected readonly uploads = signal<Partial<Record<LogoSlot, Upload>>>({});
  protected readonly over = signal<LogoSlot | null>(null);
  protected readonly error = signal('');
  protected readonly toast = signal('');
  protected readonly brandUrl = signal('');
  protected readonly fetching = signal(false);
  protected readonly plan = signal<Plan | null>(null);
  protected readonly planning = signal(false);
  protected readonly includeStyles = signal(true);
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  protected readonly busy = signal(false);
  protected readonly applied = signal<{ id: string; written: string[]; skipped: { path: string; reason: string }[] } | null>(null);
  protected readonly undone = signal(false);
  protected readonly hexBad = signal<Record<'primary' | 'secondary' | 'accent', boolean>>({ primary: false, secondary: false, accent: false });
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly palettes = computed(() => derive(this.theme()));
  protected readonly effectiveMode = computed(() => (this.theme().darkMode === 'off' ? 'light' : this.mode()));
  protected readonly rows = computed(() => contrastRows(this.theme()));
  protected readonly notes = computed(() => adjustmentNotes(this.theme()));
  protected readonly allPass = computed(() => this.rows().every((r) => r.need === 3 || (r.light.pass && (r.dark?.pass ?? true))));
  protected readonly ramps = computed(() => ({ primary: ramp(this.theme().colours.primary), secondary: ramp(this.theme().colours.secondary), accent: ramp(this.theme().colours.accent) }));
  protected readonly dirty = computed(() => JSON.stringify(this.theme()) !== this.baseline || Object.keys(this.uploads()).length > 0);
  protected readonly status = computed<'draft' | 'saved' | 'applied'>(() => (this.applied() && !this.dirty() ? 'applied' : this.state()?.saved && !this.dirty() ? 'saved' : 'draft'));
  protected readonly changing = computed(() => !!this.plan()?.files.some((f) => f.action !== 'unchanged'));

  /** The preview's colours and sizes, as style variables. */
  protected readonly vars = computed<Record<string, string>>(() => {
    const t = this.theme();
    const k = this.effectiveMode() === 'dark' ? this.palettes().dark : this.palettes().light;
    const pair = fontPair(t);
    return {
      '--p': k.primary,
      '--pi': k.primaryInk,
      '--s': t.colours.secondary,
      '--si': inkOn(t.colours.secondary),
      '--a': t.colours.accent,
      '--ai': inkOn(t.colours.accent),
      '--bg': k.background,
      '--sf': k.surface,
      '--tx': k.text,
      '--mu': k.muted,
      '--bd': k.border,
      '--lk': k.link,
      '--ok': k.success,
      '--wr': k.warning,
      '--er': k.danger,
      '--r': `${t.shape.radius}px`,
      '--pad': `${t.shape.spacing}px`,
      '--hf': pair.heading,
      '--bf': pair.body,
      '--shadow': '0 1px 2px rgb(0 0 0 / 0.08), 0 8px 24px rgb(0 0 0 / 0.06)',
    };
  });

  async ngOnInit(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    try {
      const s = await this.api.request<ThemeState>('GET', `/api/projects/theme?path=${encodeURIComponent(root)}`);
      this.state.set(s);
      this.theme.set(s.theme);
      this.baseline = JSON.stringify(s.theme);
      this.brandUrl.set(s.brandUrl);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not read the project theme.');
    }
  }

  /** Closing the tab with changes that were not applied would lose them, so the browser asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.dirty() || this.status() === 'applied') return;
    event.preventDefault();
    event.returnValue = '';
  }

  protected back(): void {
    if (this.dirty() && this.status() !== 'applied' && !confirm('You have theme changes that were not applied. Leave and lose them?')) return;
    this.store.go('pages');
  }

  // ---- steps ----
  protected go(i: number): void {
    this.step.set(i as Step);
    if (i === 3) void this.loadPlan();
  }
  protected next1(): number {
    return Math.min(3, this.step() + 1);
  }
  protected back1(): number {
    return Math.max(0, this.step() - 1);
  }

  // ---- editing ----
  protected patch(change: Partial<Theme>): void {
    this.theme.update((t) => ({ ...t, ...change }));
    this.applied.set(null);
    this.undone.set(false);
  }
  protected setShape(change: Partial<Theme['shape']>): void {
    this.patch({ shape: { ...this.theme().shape, ...change } });
  }
  protected setType(change: Partial<Theme['type']>): void {
    this.patch({ type: { ...this.theme().type, ...change } });
  }
  protected setColour(key: 'primary' | 'secondary' | 'accent', hex: string): void {
    const v = normaliseHex(hex);
    if (!v) return;
    this.hexBad.update((b) => ({ ...b, [key]: false }));
    this.patch({ colours: { ...this.theme().colours, [key]: v } });
  }
  protected typeColour(key: 'primary' | 'secondary' | 'accent', text: string): void {
    const v = normaliseHex(text);
    this.hexBad.update((b) => ({ ...b, [key]: !v && text.length >= 4 }));
    if (v) this.patch({ colours: { ...this.theme().colours, [key]: v } });
  }
  protected ink(hex: string): string {
    return inkOn(hex);
  }
  protected colourName(): string {
    const hex = this.theme().colours.primary;
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    if (mx - mn < 18) return 'Grey';
    const d = mx - mn;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return h < 20 || h >= 340 ? 'Red' : h < 45 ? 'Orange' : h < 70 ? 'Yellow' : h < 160 ? 'Green' : h < 200 ? 'Teal' : h < 255 ? 'Blue' : h < 290 ? 'Purple' : 'Pink';
  }

  protected reset(): void {
    const s = this.state();
    this.theme.set(s?.theme ?? DEFAULT_THEME);
    this.uploads.set({});
    this.applied.set(null);
    this.undone.set(false);
    this.say('Back to what the project has now.');
  }

  protected useFound(): void {
    const f = this.state()?.found;
    if (!f) return;
    if (f.primary) this.setColour('primary', f.primary);
    const match = FONT_PAIRS.find((p) => f.font && p.name.toLowerCase().includes(f.font.toLowerCase()));
    if (match) this.setType({ pair: match.id });
    this.say('Imported what was found in the project.');
  }

  protected async fetchBrand(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    this.fetching.set(true);
    this.error.set('');
    try {
      const res = await this.api.request<{ colours: Partial<Theme['colours']>; url: string }>('POST', '/api/projects/theme/brand', { path: root, url: this.brandUrl().trim() || undefined });
      this.patch({ colours: { ...this.theme().colours, ...res.colours } });
      this.say(`Colours fetched from ${res.url}. Nothing is written until you apply.`);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not fetch the colours.');
    } finally {
      this.fetching.set(false);
    }
  }

  // ---- logos ----
  protected onPick(event: Event, slot: LogoSlot): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.readFile(file, slot);
  }
  protected onDrop(event: DragEvent, slot: LogoSlot): void {
    event.preventDefault();
    this.over.set(null);
    const file = event.dataTransfer?.files?.[0];
    if (file) void this.readFile(file, slot);
  }
  private readFile(file: File, slot: LogoSlot): Promise<void> {
    return new Promise((resolve) => {
      if (file.size > 1_000_000) {
        this.error.set(`${file.name} is more than 1 MB.`);
        return resolve();
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        this.error.set('');
        this.uploads.update((u) => ({ ...u, [slot]: { filename: file.name, data: dataUrl.slice(dataUrl.indexOf(',') + 1), dataUrl, kb: Math.max(1, Math.round(file.size / 1024)) } }));
        this.applied.set(null);
        resolve();
      };
      reader.onerror = () => {
        this.error.set(`${file.name} could not be read.`);
        resolve();
      };
      reader.readAsDataURL(file);
    });
  }
  protected removeUpload(slot: LogoSlot): void {
    this.uploads.update((u) => {
      const next = { ...u };
      delete next[slot];
      return next;
    });
  }

  // ---- review and apply ----
  private body(): Record<string, unknown> {
    const root = this.store.project()!.root;
    const logos = this.slots.flatMap((slot) => {
      const u = this.uploads()[slot];
      return u ? [{ slot, filename: u.filename, data: u.data }] : [];
    });
    return { path: root, theme: this.theme(), logos, includeStyles: this.includeStyles() };
  }

  protected async loadPlan(): Promise<void> {
    if (!this.store.project()) return;
    this.planning.set(true);
    this.error.set('');
    try {
      const res = await this.api.request<{ theme: Theme; plan: Plan }>('POST', '/api/projects/theme/plan', this.body());
      this.plan.set(res.plan);
      this.open.set(new Set(res.plan.files.filter((f) => f.action !== 'unchanged').slice(0, 1).map((f) => f.path)));
    } catch (e) {
      this.plan.set(null);
      this.error.set(e instanceof Error ? e.message : 'Could not work out the files.');
    } finally {
      this.planning.set(false);
    }
  }

  protected toggleStyles(): void {
    this.includeStyles.update((v) => !v);
    void this.loadPlan();
  }

  protected toggleOpen(path: string): void {
    this.open.update((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  protected diffOf(f: PlannedFile) {
    return buildDiff(f.existing, f.content).rows;
  }
  protected name(p: string): string {
    return p.slice(p.lastIndexOf('/') + 1);
  }
  protected dir(p: string): string {
    const i = p.lastIndexOf('/');
    return i > 0 ? p.slice(0, i + 1) : '';
  }

  protected async apply(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await this.api.request<{ result: { id: string; written: string[]; skipped: { path: string; reason: string }[] }; theme: Theme; problems: string[] }>('POST', '/api/projects/theme/apply', this.body());
      this.applied.set(res.result);
      this.undone.set(false);
      this.theme.set(res.theme);
      this.baseline = JSON.stringify(res.theme);
      this.uploads.set({});
      const root = this.store.project()!.root;
      this.state.set(await this.api.request<ThemeState>('GET', `/api/projects/theme?path=${encodeURIComponent(root)}`));
      await this.loadPlan();
      this.say(`Theme applied. ${res.result.written.length} files written and backed up.${res.problems.length ? ' ' + res.problems[0] : ''}`);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not apply the theme.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async undo(): Promise<void> {
    const a = this.applied();
    const root = this.store.project()?.root;
    if (!a || !root) return;
    this.busy.set(true);
    try {
      await this.api.request('POST', '/api/projects/undo', { path: root, id: a.id });
      this.applied.set(null);
      this.undone.set(true);
      const s = await this.api.request<ThemeState>('GET', `/api/projects/theme?path=${encodeURIComponent(root)}`);
      this.state.set(s);
      this.theme.set(s.theme);
      this.baseline = JSON.stringify(s.theme);
      await this.loadPlan();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not undo.');
    } finally {
      this.busy.set(false);
    }
  }

  private say(text: string): void {
    this.toast.set(text);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4200);
  }
}
