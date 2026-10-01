import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(scriptDir, '..');
const skippedDirectoryNames = new Set([
  '.git',
  '.release-pack',
  'coverage',
  'dist',
  'node_modules'
]);

function isMarkdownFile(path) {
  return extname(path).toLowerCase() === '.md';
}

function shouldSkipDirectory(name) {
  return skippedDirectoryNames.has(name);
}

export function findMarkdownFiles(rootPath) {
  const files = [];

  function walk(currentPath) {
    const entries = readdirSync(currentPath, { withFileTypes: true });

    for (const entry of entries) {
      const nextPath = join(currentPath, entry.name);

      if (entry.isDirectory()) {
        if (shouldSkipDirectory(entry.name)) {
          continue;
        }
        walk(nextPath);
        continue;
      }

      if (entry.isFile() && isMarkdownFile(nextPath)) {
        files.push(nextPath);
      }
    }
  }

  walk(rootPath);
  return files.sort();
}

function isExternalTarget(target) {
  return /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/.test(target);
}

function splitTarget(target) {
  const [pathPart, ...anchorParts] = target.split('#');
  return {
    pathPart,
    anchor: anchorParts.length > 0 ? anchorParts.join('#') : ''
  };
}

function normalizeTarget(target) {
  if (target.startsWith('<') && target.endsWith('>')) {
    return target.slice(1, -1);
  }
  return target;
}

function normalizeAnchor(anchor) {
  return decodeURIComponent(anchor).trim().toLowerCase();
}

export function slugifyHeading(text) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function collectHeadingSlugs(markdown) {
  const slugs = new Set();
  const slugCounts = new Map();
  let inFence = false;

  for (const line of markdown.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }

    if (inFence) {
      continue;
    }

    const match = line.match(/^(#{1,6})\s+(.*)$/);
    if (!match) {
      continue;
    }

    const rawHeading = match[2].replace(/\s+#+\s*$/, '').trim();
    const baseSlug = slugifyHeading(rawHeading);
    if (!baseSlug) {
      continue;
    }

    const seenCount = slugCounts.get(baseSlug) || 0;
    slugCounts.set(baseSlug, seenCount + 1);
    slugs.add(seenCount === 0 ? baseSlug : `${baseSlug}-${seenCount}`);
  }

  return slugs;
}

function resolvePathTarget(sourceFilePath, pathPart) {
  if (!pathPart) {
    return sourceFilePath;
  }

  const resolvedPath = resolve(dirname(sourceFilePath), pathPart);
  if (existsSync(resolvedPath)) {
    return resolvedPath;
  }

  if (!extname(resolvedPath) && existsSync(`${resolvedPath}.md`)) {
    return `${resolvedPath}.md`;
  }

  return null;
}

function resolveAnchorDocument(targetPath) {
  const stats = statSync(targetPath);
  if (stats.isDirectory()) {
    const readmePath = join(targetPath, 'README.md');
    return existsSync(readmePath) ? readmePath : null;
  }
  return isMarkdownFile(targetPath) ? targetPath : null;
}

function formatError({ filePath, lineNumber, target, reason, detail }, rootPath) {
  const message = `${relative(rootPath, filePath)}:${lineNumber} ${reason} ${target}`;
  return detail ? `${message} (${detail})` : message;
}

export function checkMarkdownLinks(rootPath, markdownFiles = findMarkdownFiles(rootPath)) {
  const headingCache = new Map();
  const errors = [];

  function readHeadingSlugs(markdownPath) {
    if (!headingCache.has(markdownPath)) {
      headingCache.set(markdownPath, collectHeadingSlugs(readFileSync(markdownPath, 'utf8')));
    }
    return headingCache.get(markdownPath);
  }

  for (const markdownPath of markdownFiles) {
    const content = readFileSync(markdownPath, 'utf8');
    const lines = content.split('\n');
    let inFence = false;

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const trimmed = line.trim();

      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        inFence = !inFence;
        continue;
      }

      if (inFence) {
        continue;
      }

      const pattern = /!?\[[^\]]*]\(([^)]+)\)/g;
      let match = pattern.exec(line);

      while (match) {
        const target = normalizeTarget(match[1].trim());
        if (!isExternalTarget(target)) {
          const { pathPart, anchor } = splitTarget(target);
          const resolvedTargetPath = resolvePathTarget(markdownPath, pathPart);

          if (!resolvedTargetPath) {
            errors.push({
              filePath: markdownPath,
              lineNumber: index + 1,
              target,
              reason: 'missing-path',
              detail: pathPart || '(same-file anchor)'
            });
            match = pattern.exec(line);
            continue;
          }

          if (anchor) {
            const anchorDocumentPath = resolveAnchorDocument(resolvedTargetPath);
            if (!anchorDocumentPath) {
              errors.push({
                filePath: markdownPath,
                lineNumber: index + 1,
                target,
                reason: 'missing-anchor-target',
                detail: relative(rootPath, resolvedTargetPath)
              });
              match = pattern.exec(line);
              continue;
            }

            const knownSlugs = readHeadingSlugs(anchorDocumentPath);
            const normalizedAnchor = normalizeAnchor(anchor);
            if (!knownSlugs.has(normalizedAnchor)) {
              errors.push({
                filePath: markdownPath,
                lineNumber: index + 1,
                target,
                reason: 'missing-anchor',
                detail: `${relative(rootPath, anchorDocumentPath)}#${normalizedAnchor}`
              });
            }
          }
        }

        match = pattern.exec(line);
      }
    }
  }

  return errors.map((error) => formatError(error, rootPath));
}

export function assertNoBrokenMarkdownLinks(rootPath, markdownFiles = findMarkdownFiles(rootPath)) {
  const errors = checkMarkdownLinks(rootPath, markdownFiles);
  assert.equal(
    errors.length,
    0,
    `Broken markdown links detected:\n${errors.join('\n')}`
  );
}

function main() {
  const markdownFiles = findMarkdownFiles(workspaceRoot);
  const errors = checkMarkdownLinks(workspaceRoot, markdownFiles);

  if (errors.length > 0) {
    process.stderr.write(`Broken markdown links detected:\n${errors.join('\n')}\n`);
    process.exitCode = 1;
    return;
  }

  process.stdout.write(`Markdown link check passed: ${markdownFiles.length} files\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
