import crypto from 'node:crypto';

/**
 * A tiny MCP server (JSON over HTTP) on Launchpad's own address, so Claude Code can call Launchpad's tools: read a project file,
 * look up a library page, ask the developer questions, propose files. Each Claude Code run gets its own address with a secret
 * in it, so nothing else on this computer can call the tools, and it stops working when the run ends.
 */

export interface McpResult {
  text: string;
  isError?: boolean;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  call(input: unknown): Promise<McpResult> | McpResult;
}

interface Registered {
  secret: string;
  tools: McpTool[];
}

export class McpHub {
  private readonly runs = new Map<string, Registered>();
  /** The address Launchpad is listening on, for example http://127.0.0.1:4700. Set once it is listening. */
  base = '';

  /** Offers a set of tools for one run. Call dispose() when the run has ended. */
  register(tools: McpTool[]): { url: string; dispose: () => void } {
    const id = crypto.randomBytes(8).toString('hex');
    const secret = crypto.randomBytes(24).toString('hex');
    this.runs.set(id, { secret, tools });
    return { url: `${this.base}/mcp/${id}/${secret}`, dispose: () => void this.runs.delete(id) };
  }

  private same(a: string, b: string): boolean {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }

  /** Answers one JSON-RPC message. `status` 202 means there is nothing to send back (a notification). */
  async handle(runId: string, secret: string, message: any): Promise<{ status: number; body?: unknown }> {
    const run = this.runs.get(runId);
    if (!run || !this.same(run.secret, secret)) return { status: 404 };
    const id = message?.id;
    const reply = (result: unknown) => ({ status: 200, body: { jsonrpc: '2.0', id, result } });
    const fail = (code: number, text: string) => ({ status: 200, body: { jsonrpc: '2.0', id, error: { code, message: text } } });

    switch (message?.method) {
      case 'initialize':
        return reply({ protocolVersion: message.params?.protocolVersion ?? '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'launchpad', version: '1' } });
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: run.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) });
      case 'tools/call': {
        const tool = run.tools.find((t) => t.name === message.params?.name);
        if (!tool) return fail(-32602, `Unknown tool "${String(message.params?.name)}".`);
        try {
          const r = await tool.call(message.params?.arguments ?? {});
          return reply({ content: [{ type: 'text', text: r.text }], isError: !!r.isError });
        } catch (e) {
          return reply({ content: [{ type: 'text', text: e instanceof Error ? e.message : 'The tool failed.' }], isError: true });
        }
      }
      default:
        // notifications (no id) such as notifications/initialized need no answer
        return id === undefined || id === null ? { status: 202 } : fail(-32601, `Method not found: ${String(message?.method)}`);
    }
  }
}
