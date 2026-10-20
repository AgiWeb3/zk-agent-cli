import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio, type ServeStdioOptions } from '@modelcontextprotocol/server/stdio';
import {
  buildRecommendedOperatorSequence,
  createZkSyncAgentToolContext,
  listStandardAgentTools,
  runStandardAgentTool,
  type AgentToolContext,
  type StandardAgentToolListEntry
} from '@zk-agent/agent-tools';
import { z } from 'zod';

import packageJson from '../package.json' with { type: 'json' };

export interface CreateZkAgentMcpServerOptions {
  context?: AgentToolContext;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function inferSchemaFromExample(value: unknown): z.ZodTypeAny {
  if (value === null) {
    return z.null();
  }

  if (typeof value === 'string') {
    return z.string();
  }

  if (typeof value === 'number') {
    return z.number();
  }

  if (typeof value === 'boolean') {
    return z.boolean();
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return z.array(z.unknown());
    }

    return z.array(inferSchemaFromExample(value[0]));
  }

  if (isPlainObject(value)) {
    const shape = Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, inferSchemaFromExample(child).optional()])
    );

    return z.object(shape).partial().passthrough();
  }

  return z.unknown();
}

export function buildMcpInputSchema(
  exampleInput?: Record<string, unknown>
): z.ZodObject<z.ZodRawShape> {
  if (!exampleInput || Object.keys(exampleInput).length === 0) {
    return z.object({}).passthrough();
  }

  const inferred = inferSchemaFromExample(exampleInput);
  if (inferred instanceof z.ZodObject) {
    return inferred.passthrough();
  }

  return z.object({}).passthrough();
}

export function buildMcpToolDescription(entry: StandardAgentToolListEntry): string {
  const parts = [entry.description];

  if (entry.cliCommand) {
    parts.push(`CLI equivalent: ${entry.cliCommand}.`);
  }

  if (entry.operatorPathStage) {
    parts.push(`Operator path stage: ${entry.operatorPathStage}.`);
  }

  if (entry.aliasOf) {
    parts.push(`Compatibility alias of: ${entry.aliasOf}.`);
  }

  return parts.join(' ');
}

function buildMcpToolContent(payload: unknown): Array<{ type: 'text'; text: string }> {
  return [
    {
      type: 'text',
      text: JSON.stringify(payload, null, 2)
    }
  ];
}

export function createZkAgentMcpServer(
  options: CreateZkAgentMcpServerOptions = {}
): McpServer {
  const context = options.context ?? createZkSyncAgentToolContext();
  const toolEntries = listStandardAgentTools(context);
  const recommendedSequence = buildRecommendedOperatorSequence(toolEntries);

  const server = new McpServer(
    {
      name: 'zk-agent-cli',
      version: packageJson.version
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  for (const entry of toolEntries) {
    server.registerTool(
      entry.name,
      {
        title: entry.name,
        description: buildMcpToolDescription(entry),
        inputSchema: buildMcpInputSchema(entry.exampleInput)
      },
      async (input) => {
        const result = await runStandardAgentTool(context, entry.name, input);
        const responsePayload: Record<string, unknown> = {
          ok: result.ok,
          toolName: entry.name,
          result
        };

        return {
          content: buildMcpToolContent(responsePayload),
          structuredContent: responsePayload,
          ...(result.ok ? {} : { isError: true })
        };
      }
    );
  }

  server.registerTool(
    'zkAgentRecommendedSequence',
    {
      title: 'zkAgentRecommendedSequence',
      description:
        'Return the recommended operator-stage sequence for the current zk-agent-cli product path.',
      inputSchema: z.object({}).passthrough()
    },
    async () => {
      const responsePayload: Record<string, unknown> = {
        ok: true,
        toolName: 'zkAgentRecommendedSequence',
        recommendedSequence
      };

      return {
        content: buildMcpToolContent(responsePayload),
        structuredContent: responsePayload
      };
    }
  );

  return server;
}

export function serveZkAgentMcpServer(
  options: Pick<ServeStdioOptions, 'legacy' | 'onerror'> & CreateZkAgentMcpServerOptions = {}
): void {
  serveStdio(() => createZkAgentMcpServer({ context: options.context }), {
    legacy: options.legacy,
    onerror: options.onerror
  });
}
