import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import MagicString from "magic-string";

const key = "@awc-ui/core:definition-version:v1";
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][\dA-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][\dA-Za-z-]*))*)?(?:\+[\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*)?$/;
const runtimeClient = /[/\\]@stencil[/\\]core[/\\]internal[/\\]client[/\\]index\.js(?:\?.*)?$/;

interface MarkerContext {
  addWatchFile(id: string): void;
  error(message: string): never;
}

function readCoreVersion(path: string): string {
  const { name, version } = JSON.parse(readFileSync(path, "utf8"));
  if (name !== "@awc-ui/core" || typeof version !== "string" || versionPattern.exec(version)?.[0] !== version) {
    throw new Error("Invalid Core package version in " + path);
  }
  return version;
}

export function markCoreConstructors({ manifestPath, cacheSymbol = false }: {
  manifestPath: string;
  cacheSymbol?: boolean;
}) {
  const path = resolve(manifestPath);
  const version = readCoreVersion(path);

  return {
    name: "awc-definition-version",
    buildStart(this: MarkerContext) {
      this.addWatchFile(path);
      if (readCoreVersion(path) !== version) {
        this.error("Core package version changed. Restart the build.");
      }
    },
    transform(this: MarkerContext, code: string, id: string) {
      if (!runtimeClient.test(id)) return null;
      this.addWatchFile(path);
      const file = ts.createSourceFile("stencil-runtime.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      const output = new MagicString(code);
      if (code.includes(key)) this.error("Stencil runtime already contains an AWC constructor marker: " + id);
      const totals = { proxyDirect: 0, proxyFallback: 0, defineLazy: 0 };
      let proxyDeclaration: ts.VariableDeclaration | undefined;
      const defineVersion = `Symbol.for(${JSON.stringify(key)}), { value: ${JSON.stringify(version)} }`;
      const wrapWithCachedMarker = (expression: ts.Expression) => {
        output.appendLeft(expression.getStart(file), "markAwcDefinition(");
        output.appendRight(expression.end, ")");
      };

      function visit(node: ts.Node, runtimeFunction?: string) {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) &&
            (node.name.text === "proxyCustomElement" || node.name.text === "bootstrapLazy")) {
          runtimeFunction = node.name.text;
          if (runtimeFunction === "proxyCustomElement") proxyDeclaration = node;
        }
        if (runtimeFunction === "proxyCustomElement" && ts.isReturnStatement(node) && node.expression) {
          const expression = node.expression;
          if (ts.isClassExpression(expression) && expression.heritageClauses?.some(clause =>
            clause.types.some(type => type.expression.getText(file) === "Proxied"))) {
            if (cacheSymbol) wrapWithCachedMarker(expression);
            totals.proxyDirect++;
          } else if (ts.isIdentifier(expression) && expression.text === "Cstr") {
            if (cacheSymbol) wrapWithCachedMarker(expression);
            totals.proxyFallback++;
          }
        }
        if (runtimeFunction === "bootstrapLazy" && ts.isCallExpression(node) &&
            node.expression.getText(file) === "customElements2.define" && node.arguments.length >= 2) {
          const expression = node.arguments[1];
          if (ts.isCallExpression(expression) && expression.expression.getText(file) === "proxyComponent" &&
              expression.arguments[0]?.getText(file) === "HostElement") {
            if (cacheSymbol) {
              wrapWithCachedMarker(expression);
            } else {
              output.appendLeft(expression.getStart(file), "Object.defineProperty(");
              output.appendRight(expression.end, `, ${defineVersion})`);
            }
            totals.defineLazy++;
          }
        }
        ts.forEachChild(node, child => visit(child, runtimeFunction));
      }
      visit(file);
      const proxyStatement = proxyDeclaration?.parent.parent;
      if (!proxyDeclaration || !proxyStatement || !ts.isVariableStatement(proxyStatement) ||
          proxyStatement.parent !== file || proxyStatement.declarationList.declarations.length !== 1 ||
          !proxyDeclaration.initializer || !ts.isArrowFunction(proxyDeclaration.initializer) ||
          proxyDeclaration.initializer.parameters.map(parameter => parameter.getText(file)).join(",") !== "Cstr,compactMeta" ||
          Object.values(totals).some(value => value !== 1)) {
        this.error(`Unexpected Stencil runtime registration paths in ${id}: ${JSON.stringify(totals)}`);
      }
      // The packaged CSR and SSR-capable runtimes compress differently.
      // Both forms mark exactly the constructor Stencil is about to register.
      if (cacheSymbol) {
        output.prepend(`
const awcDefinitionKey = Symbol.for(${JSON.stringify(key)});
function markAwcDefinition(ctor) {
  return Object.defineProperty(ctor, awcDefinitionKey, { value: ${JSON.stringify(version)} });
}
`);
      } else {
        // Keep Stencil's success and fallback returns intact, and mark the
        // selected constructor before returning it to the direct registry.
        output.overwrite(proxyDeclaration.name.getStart(file), proxyDeclaration.name.end, "awcProxyCustomElement");
        output.appendRight(proxyStatement.end, `
var proxyCustomElement = (Cstr, compactMeta) =>
  Object.defineProperty(awcProxyCustomElement(Cstr, compactMeta), ${defineVersion});
`);
      }
      return { code: output.toString(), map: output.generateMap({ hires: true, includeContent: true }) };
    },
  };
}
