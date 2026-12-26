import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packagesRoot = resolve(packageDir, '..');
const outputDir = join(packageDir, 'dist', 'types');

export function buildDeclarations() {
  const config = ts.readConfigFile(join(packageDir, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, packageDir);
  if (parsed.errors.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(parsed.errors, {
    getCanonicalFileName: path => path, getCurrentDirectory: () => packageDir, getNewLine: () => '\n'
  }));
  const paths = {};
  for (const dir of readdirSync(packagesRoot, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
    const manifest = JSON.parse(readFileSync(join(packagesRoot, dir.name, 'package.json'), 'utf8'));
    if (manifest.name.startsWith('@zk-agent/') && manifest.main === './src/index.ts') {
      paths[manifest.name] = [join(packagesRoot, dir.name, 'src', 'index.ts')];
    }
  }
  const program = ts.createProgram(['sdk', 'mcp'].map(name => join(packageDir, 'src', `${name}.ts`)), {
    ...parsed.options,
    paths,
    rootDir: packagesRoot,
    outDir: outputDir,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    declarationMap: false,
    sourceMap: false,
    incremental: false
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: path => path,
    getCurrentDirectory: () => packageDir,
    getNewLine: () => '\n'
  }));

  rmSync(outputDir, { recursive: true, force: true });
  const writeDeclaration = (path, text) => {
    // JS bundles private workspace modules; declarations must be self-contained
    // too. Preserve their real type graph, but resolve private package imports
    // to the declaration files emitted in this tarball, not unpublished packages.
    const resolvePrivateImport = (name) => {
      const privateDir = name.slice('@zk-agent/'.length);
      if (privateDir.includes('/')) throw new Error(`Unsupported declaration subpath: ${name}`);
      const manifest = JSON.parse(readFileSync(join(packagesRoot, privateDir, 'package.json'), 'utf8'));
      if (manifest.name !== name || manifest.main !== './src/index.ts') {
        throw new Error(`Unsupported private declaration entrypoint: ${name}`);
      }
      let target = relative(dirname(path), join(outputDir, privateDir, 'src', 'index.js')).split(sep).join('/');
      if (!target.startsWith('.')) target = `./${target}`;
      return target;
    };
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const edits = [];
    function visit(node) {
      let specifier;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
      if (specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith('@zk-agent/')) {
        edits.push({ start: specifier.getStart(source), end: specifier.end,
          text: JSON.stringify(resolvePrivateImport(specifier.text)) });
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    let portable = text;
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      portable = portable.slice(0, edit.start) + edit.text + portable.slice(edit.end);
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, portable);
  };
  // JSON inputs participate in typechecking but have no declaration output.
  // Emitting them sets emitSkipped without diagnostics, so emit TS sources only.
  for (const source of program.getSourceFiles().filter(source =>
    !source.isDeclarationFile && source.fileName.endsWith('.ts') && source.fileName.startsWith(`${packagesRoot}/`))) {
    const emitted = program.emit(source, writeDeclaration);
    if (emitted.emitSkipped || emitted.diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(emitted.diagnostics, {
      getCanonicalFileName: path => path, getCurrentDirectory: () => packageDir, getNewLine: () => '\n'
    }) || `SDK declaration emission skipped: ${source.fileName}`);
  }
  for (const name of ['sdk', 'mcp']) {
    writeFileSync(join(packageDir, 'dist', `${name}.d.ts`),
      `export * from './types/zk-agent-cli/src/${name}.js';\n`);
  }
}
