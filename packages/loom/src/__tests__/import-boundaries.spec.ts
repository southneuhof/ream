import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'
import { compileStyle, compileTemplate, parse } from 'vue/compiler-sfc'
import { expect, it } from 'vitest'
import packageJson from '../../package.json'

const packageRoot = resolve(__dirname, '../..')
const sourceRoot = join(packageRoot, 'src')
const within = (path: string, directory: string) => path === directory || path.startsWith(directory + '/')
const sourcePath = (file: string) => relative(sourceRoot, file).split(sep).join('/')
const isTestPath = (path: string) => /(?:^|\/)(?:__tests__|__type-tests__|__mocks__|test|tests)(?:\/|$)|\.(?:spec|test|type-test)\./.test(path)
const paths = readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => sourcePath(join(entry.parentPath, entry.name)))
  .sort()
const files = paths.filter((file) => /\.(?:ts|tsx|vue)$/.test(file))
const productionFiles = files.filter((file) => !isTestPath(file))
const sourceFiles = new Set(files)
const productionSet = new Set(productionFiles)
const exportEntries: [string, unknown][] = Object.entries(packageJson.exports)
const packageEntries = new Map<string, string>(exportEntries.flatMap(([key, target]) =>
  typeof target === 'string'
    ? [[key === '.' ? packageJson.name : packageJson.name + key.slice(1), sourcePath(resolve(packageRoot, target))]]
    : [],
))

interface ImportEdge {
  specifier: string
  target: string
  runtime: boolean
}

function parseScript(file: string, source: string, kind?: ts.ScriptKind) {
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind)
}

function readSource(file: string) {
  const source = readFileSync(join(sourceRoot, file), 'utf8')
  if (!file.endsWith('.vue')) return { scripts: [{ ast: parseScript(file, source), offset: 0, src: undefined }] }

  const { descriptor, errors } = parse(source, { filename: file })
  if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)
  const scripts = [descriptor.script, descriptor.scriptSetup].flatMap((script) => script ? [{
    ast: parseScript(file, script.content, script.lang === 'tsx' || script.lang === 'jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
    offset: script.loc.start.line - 1,
    src: script.src,
  }] : [])
  return { scripts, descriptor }
}

function visitNodes(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node)
  ts.forEachChild(node, (child) => visitNodes(child, visit))
}

function compileTemplateScript(file: string, template: string) {
  const result = compileTemplate({
    source: template,
    filename: file,
    id: file,
    compilerOptions: { expressionPlugins: ['typescript'] },
  })
  if (result.errors.length) throw new Error(`${file}: ${result.errors.join('\n')}`)
  return parseScript(file, result.code, ts.ScriptKind.TS)
}

function importTarget(file: string, specifier: string): string {
  const entry = packageEntries.get(specifier)
  if (entry) return entry
  if (!specifier.startsWith('.')) return specifier
  const path = sourcePath(resolve(sourceRoot, dirname(file), specifier))
  const tsPath = path.replace(/\.jsx?$/, '.ts')
  return [path, tsPath, path.replace(/\.jsx$/, '.tsx'), path + '.ts', path + '.tsx', path + '.vue', path + '/index.ts', path + '/index.tsx']
    .find((candidate) => sourceFiles.has(candidate)) ?? path
}

function importsOf(file: string, { scripts, descriptor } = readSource(file)): ImportEdge[] {
  const edges: ImportEdge[] = []
  const add = (specifier: string, runtime: boolean) => edges.push({ specifier, target: importTarget(file, specifier), runtime })

  function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly
      add(node.moduleSpecifier.text, !typeOnly)
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteralLike(node.moduleReference.expression)) {
      add(node.moduleReference.expression.text, !node.isTypeOnly)
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
      add(node.argument.literal.text, false)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const specifier = node.arguments[0]
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        throw new Error(`${file} uses a dynamic import without a literal path`)
      }
      add(specifier.text, true)
    }
  }

  for (const script of scripts) {
    if (script.src) add(script.src, true)
    visitNodes(script.ast, visit)
  }
  const template = descriptor?.template?.content
  if (template?.includes('import')) {
    visitNodes(compileTemplateScript(file, template), (node) => {
      if (ts.isCallExpression(node)) visit(node)
    })
  }
  return edges
}

const sources = new Map(productionFiles.map((file) => [file, readSource(file)]))
const graph = new Map([...sources].map(([file, source]) => [file, importsOf(file, source)]))

it.each([
  {
    rule: 'keeps base components decoupled from framework and app layers',
    from: ['components/base'],
    forbidden: ['adapters', 'runtime', 'router', 'components/composites', 'vue-router'],
  },
  {
    rule: 'keeps input components decoupled from composite workflows',
    from: ['components/inputs'],
    forbidden: ['components/composites'],
  },
  {
    rule: 'keeps views private to their directory and the public entry point',
    from: [''],
    except: ['components/views', 'index.ts'],
    forbidden: ['components/views'],
    allow: (file: string, edge: ImportEdge) =>
      within(file, 'resources') && edge.target === 'components/views/contracts.ts' && !edge.runtime,
  },
  {
    rule: 'keeps form renderers, inputs, and composites decoupled from display',
    from: ['renderers/form.ts', 'components/inputs', 'components/composites'],
    forbidden: ['display'],
  },
])('$rule', ({ from, except = [], forbidden, allow = () => false }) => {
  const violations = [...graph].flatMap(([file, edges]) => {
    if (!from.some((directory) => directory === '' || within(file, directory))) return []
    if (except.some((path) => within(file, path))) return []
    return edges
      .filter((edge) => forbidden.some((path) => within(edge.target, path)) && !allow(file, edge))
      .map(({ target }) => `${file} imports ${target}`)
  })
  expect(violations).toEqual([])
})

it('keeps foundational contracts free of outward imports and re-exports', () => {
  const violations = files.filter((file) => within(file, 'contracts')).flatMap((file) =>
    (graph.get(file) ?? importsOf(file))
      .filter(({ target }) => !within(target, 'contracts'))
      .map(({ target }) => `${file} imports ${target}`),
  )
  expect(violations).toEqual([])
})

it('has no runtime import cycles, including lazy imports', () => {
  const active = new Set<string>()
  const visited = new Set<string>()
  const cycles: string[] = []

  function visit(file: string) {
    if (active.has(file)) {
      const path = [...active]
      cycles.push(path.slice(path.indexOf(file)).concat(file).join(' -> '))
      return
    }
    if (visited.has(file)) return

    active.add(file)
    for (const { target, runtime } of graph.get(file) ?? []) {
      if (runtime && productionSet.has(target)) visit(target)
    }
    active.delete(file)
    visited.add(file)
  }

  for (const file of productionFiles) visit(file)
  expect(cycles).toEqual([])
})

it('exports only explicit production entry points and keeps test modules private', () => {
  const invalidExports = exportEntries.flatMap(([key, target]) =>
    key.includes('*') || typeof target !== 'string' || !target.startsWith('./src/') || target.includes('*')
      || !productionSet.has(sourcePath(resolve(packageRoot, target)))
      ? [`${key} -> ${JSON.stringify(target)}`]
      : [],
  )
  const testImports = [...graph].flatMap(([file, edges]) => edges
    .filter(({ target }) => sourceFiles.has(target) && isTestPath(target))
    .map(({ target }) => `${file} imports ${target}`),
  )
  expect([...invalidExports, ...testImports]).toEqual([])
})

function lineAt(ast: ts.SourceFile, position: number) {
  return ast.getLineAndCharacterOfPosition(position).line + 1
}

function scriptComments(ast: ts.SourceFile) {
  const comments = new Map<number, string>()

  function visit(node: ts.Node) {
    if (ts.isJSDoc(node) || ts.isJsxText(node)) return
    const children = node.getChildren(ast)
    if (children.length && node.kind !== ts.SyntaxKind.EndOfFileToken) {
      children.forEach(visit)
      return
    }
    const start = node.getFullStart()
    const token = node.getStart(ast)
    if (start === token) return
    const leading = ts.getLeadingCommentRanges(ast.text, start) ?? []
    const trailing = ts.getTrailingCommentRanges(ast.text, start) ?? []
    for (const range of [...leading, ...trailing]) {
      if (range.end <= token) comments.set(range.pos, ast.text.slice(range.pos, range.end))
    }
  }

  visit(ast)
  return comments
}

it('allows only the recorded external-constraint comments in production', () => {
  const allowed = new Set([
    'contracts/access.ts:1: /** Backend authorization stays authoritative. */',
    'components/inputs/iconSelect.utils.ts:31: // Some stylesheets are cross-origin and throw when reading cssRules.',
  ])
  const violations: string[] = []

  for (const [file, { scripts, descriptor }] of sources) {
    for (const { ast, offset } of scripts) {
      for (const [position, comment] of scriptComments(ast)) {
        const entry = `${file}:${offset + lineAt(ast, position)}: ${comment}`
        if (!allowed.delete(entry)) violations.push(entry)
      }
    }
    const nodes = [...(descriptor?.template?.ast?.children ?? [])]
    const htmlElement = 1
    const htmlComment = 3
    for (const node of nodes) {
      if (node.type === htmlComment) violations.push(`${file}:${node.loc.start.line}: ${node.loc.source}`)
      if (node.type === htmlElement) nodes.push(...node.children)
    }
  }

  expect(violations).toEqual([])
})

function cssImports(file: string, source: string) {
  const { errors, rawResult } = compileStyle({ source, filename: file, id: file, trim: false })
  if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)

  const imports: string[] = []
  rawResult?.root.walkAtRules(/^import$/i, ({ params }) => {
    const match = /^(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s"'();]+)(?=\s*\)))/i.exec(params)
    const specifier = match?.[1] ?? match?.[2] ?? match?.[3]
    if (specifier) imports.push(specifier)
  })
  return imports
}

it('uses every hard dependency and keeps root re-exports explicit', () => {
  const imports = new Set([...graph.values()].flatMap((edges) => edges.map(({ specifier }) => specifier)))
  for (const file of paths.filter((path) => path.endsWith('.css') && !isTestPath(path))) {
    for (const specifier of cssImports(file, readFileSync(join(sourceRoot, file), 'utf8'))) imports.add(specifier)
  }
  for (const [file, { descriptor }] of sources) {
    for (const style of descriptor?.styles ?? []) {
      if (style.src) imports.add(style.src)
      if (!style.lang || style.lang === 'css') {
        for (const specifier of cssImports(file, style.content)) imports.add(specifier)
      }
    }
  }

  const unusedDependencies = Object.keys(packageJson.dependencies)
    .filter((dependency) => ![...imports].some((specifier) => within(specifier, dependency)))
  const { ast } = readSource('index.ts').scripts[0]
  const wildcardExports = ast.statements
    .filter((node) => ts.isExportDeclaration(node) && !node.exportClause)
    .map((node) => `index.ts:${lineAt(ast, node.getStart(ast))}: ${node.getText(ast)}`)

  expect({ unusedDependencies, wildcardExports }).toEqual({ unusedDependencies: [], wildcardExports: [] })
})

function propertyName(expression: ts.Expression) {
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text
  if (ts.isElementAccessExpression(expression) && ts.isStringLiteralLike(expression.argumentExpression)) {
    return expression.argumentExpression.text
  }
}

function unwrapExpression(expression: ts.Expression) {
  while (ts.isParenthesizedExpression(expression) || ts.isNonNullExpression(expression)) expression = expression.expression
  return expression
}

function expressionName(expression: ts.Expression) {
  const node = unwrapExpression(expression)
  return ts.isIdentifier(node) ? node.text : propertyName(node)
}

function isMemberAccess(node: ts.Node): node is ts.PropertyAccessExpression | ts.ElementAccessExpression {
  return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
}

function forbiddenRuntimeAccess(node: ts.Node) {
  if (isMemberAccess(node) && propertyName(node) === 'props') {
    const owner = expressionName(node.expression)
    if (owner === 'vnode' || owner === 'Form') return `${owner}.props`
  }
  if (!ts.isCallExpression(node)) return
  const callee = unwrapExpression(node.expression)
  if (!isMemberAccess(callee) || expressionName(callee.expression) !== 'Object') return
  const method = propertyName(callee)
  if (method === 'freeze' || method === 'defineProperty') return `Object.${method}()`
}

function typeKind(type: ts.TypeNode | undefined) {
  while (type && ts.isParenthesizedTypeNode(type)) type = type.type
  return type?.kind
}

it('keeps production free of runtime prop introspection and object freezing', () => {
  const violations: string[] = []
  for (const [file, { scripts, descriptor }] of sources) {
    for (const { ast, offset } of scripts) {
      visitNodes(ast, (node) => {
        const access = forbiddenRuntimeAccess(node)
        if (access) violations.push(`${file}:${offset + lineAt(ast, node.getStart(ast))}: ${access}`)
      })
    }
    if (descriptor?.template) {
      visitNodes(compileTemplateScript(file, descriptor.template.content), (node) => {
        const access = forbiddenRuntimeAccess(node)
        if (access) violations.push(`${file} template: ${access}`)
      })
    }
  }
  expect(violations).toEqual([])
})

it('keeps production types free of custom error brands', () => {
  const violations: string[] = []
  for (const [file, { scripts }] of sources) {
    for (const { ast, offset } of scripts) {
      visitNodes(ast, (node) => {
        if (!ts.isPropertySignature(node) || typeKind(node.type) !== ts.SyntaxKind.NeverKeyword) return
        const name = ts.isComputedPropertyName(node.name) ? node.name.expression : node.name
        if ((ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text.startsWith('__')) {
          violations.push(`${file}:${offset + lineAt(ast, node.getStart(ast))}: ${name.text}`)
        }
      })
    }
  }
  expect(violations).toEqual([])
})

it('keeps config type bypasses out of throw assertions', () => {
  const configFactories = new Set(['defineResource', 'defineForm', 'defineTable', 'defineDetail'])
  const violations: string[] = []
  for (const file of files.filter((path) => path.endsWith('.spec.ts') && path.split('/').includes('__tests__'))) {
    const { ast } = readSource(file).scripts[0]
    const factories = new Set(configFactories)
    for (const statement of ast.statements) {
      if (!ts.isImportDeclaration(statement)) continue
      const bindings = statement.importClause?.namedBindings
      if (!bindings || !ts.isNamedImports(bindings)) continue
      for (const { propertyName: imported, name } of bindings.elements) {
        if (imported && configFactories.has(imported.text)) factories.add(name.text)
      }
    }

    visitNodes(ast, (assertion) => {
      if (!ts.isCallExpression(assertion) || !isMemberAccess(assertion.expression) || propertyName(assertion.expression) !== 'toThrow') return
      let subject: ts.Expression = assertion.expression.expression
      while (isMemberAccess(subject) || ts.isParenthesizedExpression(subject)) subject = subject.expression
      if (!ts.isCallExpression(subject)) return
      const expectCall = subject.expression
      if (!(ts.isIdentifier(expectCall) && expectCall.text === 'expect') &&
          !(isMemberAccess(expectCall) && expressionName(expectCall.expression) === 'expect' && propertyName(expectCall) === 'soft')) return
      const asserted = subject.arguments[0]
      if (!asserted) return

      visitNodes(asserted, (call) => {
        if (!ts.isCallExpression(call)) return
        const factory = expressionName(call.expression)
        if (!factory || !factories.has(factory)) return
        for (const argument of call.arguments) {
          visitNodes(argument, (cast) => {
            if (!ts.isAsExpression(cast)) return
            const kind = typeKind(cast.type)
            if (kind === ts.SyntaxKind.AnyKeyword || kind === ts.SyntaxKind.NeverKeyword) {
              violations.push(`${file}:${lineAt(ast, cast.getStart(ast))}: ${factory} with ${cast.type.getText(ast)}`)
            }
          })
        }
      })
    })
  }
  expect(violations).toEqual([])
})
