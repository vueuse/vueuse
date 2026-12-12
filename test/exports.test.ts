import { resolve } from 'node:path'
import { checkBuildState } from 'tsdown-stale-guard'
import { describePackagesApiSnapshots } from 'tsnapi/vitest'
import ts from 'typescript'
import { expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')

describePackagesApiSnapshots({
  cwd: root,
  beforeEach: async (ctx) => {
    const result = await checkBuildState({ root: ctx.packageRoot })
    if (!result.fresh) {
      throw new Error('Build is not fresh, run `pnpm build` to fix it')
    }
  },
})

it('@vueuse/core declarations reference the global types they use', () => {
  const coreDist = resolve(root, 'packages/core/dist').replaceAll('\\', '/')
  const program = ts.createProgram([`${coreDist}/index.d.ts`], {
    noEmit: true,
    strict: true,
    skipLibCheck: false,
    types: [],
    lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  })
  const diagnostics = ts.getPreEmitDiagnostics(program)
    .filter(diagnostic => !diagnostic.file || diagnostic.file.fileName.startsWith(coreDist))
  expect(ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: fileName => fileName,
    getCurrentDirectory: () => root,
    getNewLine: () => '\n',
  })).toBe('')
})
