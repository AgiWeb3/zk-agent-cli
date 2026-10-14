import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

function writeBody(
  response: import('node:http').ServerResponse,
  statusCode: number,
  contentType: string,
  value: string | Buffer
): void {
  response.statusCode = statusCode;
  response.setHeader('Content-Type', contentType);
  response.end(value);
}

function writeJson(
  response: import('node:http').ServerResponse,
  statusCode: number,
  value: unknown
): void {
  writeBody(
    response,
    statusCode,
    'application/json; charset=utf-8',
    `${JSON.stringify(value, null, 2)}\n`
  );
}

function contentTypeFor(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.js':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.txt':
      return 'text/plain; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

function isSafeResolvedPath(rootDir: string, filePath: string): boolean {
  if (filePath === rootDir) return true;
  const rootWithSeparator = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  return filePath.startsWith(rootWithSeparator);
}

export interface StaticServerOptions {
  rootDir: string;
  host: string;
  port: number;
  healthPath?: string;
  healthPayload?: () => unknown;
}

export async function startStaticServer(options: StaticServerOptions): Promise<{
  close(): Promise<void>;
  origin: string;
  port: number;
}> {
  const rootDir = path.resolve(options.rootDir);
  const healthPath = options.healthPath?.trim() || '/health';

  const server = createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url || '/', 'http://localhost');
      const pathname = decodeURIComponent(requestUrl.pathname);
      const method = request.method || 'GET';

      if (method === 'OPTIONS') {
        writeJson(response, 204, {});
        return;
      }

      if (method === 'GET' && pathname === healthPath) {
        writeJson(response, 200, options.healthPayload ? options.healthPayload() : { ok: true });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        writeJson(response, 405, { error: `Unsupported static-server method: ${method}` });
        return;
      }

      const relativePath = pathname === '/' ? '/index.html' : pathname;
      const filePath = path.resolve(rootDir, `.${relativePath}`);

      if (!isSafeResolvedPath(rootDir, filePath)) {
        writeJson(response, 403, { error: 'Forbidden path' });
        return;
      }

      const fileStats = await stat(filePath).catch(() => null);
      if (!fileStats?.isFile()) {
        writeJson(response, 404, { error: `Static file not found: ${pathname}` });
        return;
      }

      const body = await readFile(filePath);
      response.statusCode = 200;
      response.setHeader('Content-Type', contentTypeFor(filePath));
      response.end(method === 'HEAD' ? undefined : body);
    } catch (error) {
      writeJson(response, 500, {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  const address = await new Promise<{ address: string; port: number }>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, options.host, () => {
      const bound = server.address();
      if (!bound || typeof bound === 'string') {
        reject(new Error('Unable to resolve static server address.'));
        return;
      }

      resolve({
        address: bound.address,
        port: bound.port
      });
    });
  });

  return {
    origin: `http://${address.address}:${address.port}`,
    port: address.port,
    close: async () =>
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      })
  };
}
