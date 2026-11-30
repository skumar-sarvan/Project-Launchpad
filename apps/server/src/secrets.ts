import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_MODEL, USER_DIR } from './config.ts';

export type Provider = 'auto' | 'claude-code' | 'api';

interface StoredSettings {
  apiKey?: string;
  model?: string;
  provider?: Provider;
  /** Claude Code's own model name or alias. Empty means Claude Code's default. */
  ccModel?: string;
  /** Learn how a project is written whenever it is opened. On unless turned off. */
  autoLearn?: boolean;
}

export interface PublicSettings {
  hasKey: boolean;
  keySource: 'file' | 'env' | 'none';
  /** The last 4 characters only, so the developer can tell which key is in use. */
  keyHint: string | null;
  model: string;
  /** How the assistant is reached: Claude Code (the developer's own sign-in), an API key, or whichever is available. */
  provider: Provider;
  ccModel: string;
  autoLearn: boolean;
}

/** The developer's own settings file. The key lives here, never in a project and never in the browser. */
export class SettingsStore {
  readonly file: string;
  private readonly env: NodeJS.ProcessEnv;

  constructor(dir: string = USER_DIR, env: NodeJS.ProcessEnv = process.env) {
    this.file = path.join(dir, 'secrets.json');
    this.env = env;
  }

  private read(): StoredSettings {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8')) as StoredSettings;
    } catch {
      return {};
    }
  }

  getApiKey(): string | undefined {
    return this.read().apiKey?.trim() || this.env['ANTHROPIC_API_KEY']?.trim() || undefined;
  }

  getProvider(): Provider {
    const p = this.read().provider;
    return p === 'claude-code' || p === 'api' ? p : 'auto';
  }

  getAutoLearn(): boolean {
    return this.read().autoLearn !== false;
  }

  getCcModel(): string {
    return this.read().ccModel?.trim() ?? '';
  }

  getModel(): string {
    return this.read().model?.trim() || DEFAULT_MODEL;
  }

  /** Never returns the key itself. */
  publicSettings(): PublicSettings {
    const stored = this.read();
    const fileKey = stored.apiKey?.trim();
    const envKey = this.env['ANTHROPIC_API_KEY']?.trim();
    const key = fileKey || envKey;
    return {
      hasKey: !!key,
      keySource: fileKey ? 'file' : envKey ? 'env' : 'none',
      keyHint: key ? key.slice(-4) : null,
      model: this.getModel(),
      provider: this.getProvider(),
      ccModel: this.getCcModel(),
      autoLearn: this.getAutoLearn(),
    };
  }

  /** An empty string for apiKey removes the stored key. Leaving a field out keeps it as it is. */
  save(update: { apiKey?: string; model?: string; provider?: Provider; ccModel?: string; autoLearn?: boolean }): PublicSettings {
    const next = this.read();
    if (update.apiKey !== undefined) {
      const key = update.apiKey.trim();
      if (key) {
        next.apiKey = key;
      } else {
        delete next.apiKey;
      }
    }
    if (update.model !== undefined) {
      const model = update.model.trim();
      if (model) {
        next.model = model;
      } else {
        delete next.model;
      }
    }
    if (update.provider !== undefined) {
      if (update.provider === 'auto') delete next.provider;
      else next.provider = update.provider;
    }
    if (update.autoLearn !== undefined) next.autoLearn = update.autoLearn;
    if (update.ccModel !== undefined) {
      const m = update.ccModel.trim();
      if (m) next.ccModel = m;
      else delete next.ccModel;
    }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(next, null, 2), { mode: 0o600 });
    return this.publicSettings();
  }
}
