import assert from 'node:assert/strict';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const fixture = fileURLToPath(new URL('./fixtures/sdk-consumer.mts', import.meta.url));

export function assertInstalledTypes(projectRoot) {
  const source = join(projectRoot, 'sdk-consumer.mts');
  writeFileSync(source, readFileSync(fixture));
  const options = {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    // Never inherit @types from ancestors or workspace typeRoots/paths.
    types: [],
    typeRoots: [join(projectRoot, 'node_modules', '@types')]
  };
  const program = ts.createProgram([source], options);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: path => path,
    getCurrentDirectory: () => projectRoot,
    getNewLine: () => '\n'
  }));
  const tsLibRoot = realpathSync(dirname(ts.getDefaultLibFilePath(options)));
  const installedRoot = realpathSync(projectRoot);
  let declarations = 0;
  for (const file of program.getSourceFiles()) {
    const path = realpathSync(file.fileName);
    const under = (root) => {
      const rel = relative(root, path);
      return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('../');
    };
    assert.ok(under(installedRoot) || path.startsWith(`${tsLibRoot}/`),
      `Installed type consumer resolved a non-installed file: ${path}`);
    if (path.includes('/zk-agent-cli/dist/') && file.isDeclarationFile) {
      declarations++;
      assert.ok(!file.text.includes('@zk-agent/'), 'Private workspace type reference escaped into the package');
    }
  }
  assert.ok(declarations > 2, 'Consumer must resolve the real transitive declaration graph');
  return declarations;
}
