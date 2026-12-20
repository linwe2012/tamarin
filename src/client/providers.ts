import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { ParsedDocument, Range as CoreRange, parseTamarinDocument } from '../core/parser';
import {
  CompletionKind,
  OutlineNode,
  formatTamarinDocument,
  getCodeLensItems,
  getCompletions,
  getDefinitions,
  getDocumentOutline,
  getHoverInfo,
  getReferences,
  getSignatureHelp,
  getWordAtPosition,
} from '../core/features';

export function toVsRange(r: CoreRange): vscode.Range {
  return new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
}

export class TamarinDocumentCache {
  private readonly cache = new Map<string, { version: number; parsed: ParsedDocument }>();

  get(doc: vscode.TextDocument): ParsedDocument {
    const key = doc.uri.toString();
    const cached = this.cache.get(key);
    if (cached && cached.version === doc.version) {
      return cached.parsed;
    }
    const parsed = parseTamarinDocument(doc.getText());
    this.cache.set(key, { version: doc.version, parsed });
    return parsed;
  }

  delete(uri: vscode.Uri): void {
    this.cache.delete(uri.toString());
  }
}

function mapOutlineKind(kind: OutlineNode['kind']): vscode.SymbolKind {
  switch (kind) {
    case 'theory':
      return vscode.SymbolKind.Module;
    case 'function':
      return vscode.SymbolKind.Function;
    case 'equation':
      return vscode.SymbolKind.Operator;
    case 'macro':
      return vscode.SymbolKind.Constant;
    case 'predicate':
      return vscode.SymbolKind.Boolean;
    case 'rule':
      return vscode.SymbolKind.Method;
    case 'lemma':
      return vscode.SymbolKind.Property;
    case 'restriction':
    case 'axiom':
      return vscode.SymbolKind.Interface;
    case 'tactic':
      return vscode.SymbolKind.Struct;
    case 'section':
      return vscode.SymbolKind.Namespace;
  }
}

function toDocumentSymbol(node: OutlineNode): vscode.DocumentSymbol {
  const sym = new vscode.DocumentSymbol(
    node.name,
    node.detail,
    mapOutlineKind(node.kind),
    toVsRange(node.range),
    toVsRange(node.selectionRange)
  );
  sym.children = node.children.map(toDocumentSymbol);
  return sym;
}

function mapCompletionKind(kind: CompletionKind): vscode.CompletionItemKind {
  switch (kind) {
    case 'keyword':
      return vscode.CompletionItemKind.Keyword;
    case 'function':
      return vscode.CompletionItemKind.Function;
    case 'macro':
      return vscode.CompletionItemKind.Constant;
    case 'predicate':
      return vscode.CompletionItemKind.Property;
    case 'fact':
      return vscode.CompletionItemKind.Class;
    case 'rule':
      return vscode.CompletionItemKind.Method;
    case 'lemma':
      return vscode.CompletionItemKind.Event;
    case 'restriction':
      return vscode.CompletionItemKind.Interface;
    case 'tactic':
      return vscode.CompletionItemKind.Struct;
    case 'builtin':
      return vscode.CompletionItemKind.Module;
    case 'attribute':
      return vscode.CompletionItemKind.EnumMember;
    case 'operator':
      return vscode.CompletionItemKind.Operator;
  }
}

function resolveIncludeUri(doc: vscode.TextDocument, includePath: string): vscode.Uri | undefined {
  if (doc.uri.scheme !== 'file') return undefined;
  const dir = path.dirname(doc.uri.fsPath);
  return vscode.Uri.file(path.resolve(dir, includePath));
}

export class TamarinDocumentSymbolProvider implements vscode.DocumentSymbolProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
    return getDocumentOutline(this.cache.get(document)).map(toDocumentSymbol);
  }
}

export class TamarinWorkspaceSymbolProvider implements vscode.WorkspaceSymbolProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  async provideWorkspaceSymbols(query: string): Promise<vscode.SymbolInformation[]> {
    const q = query.trim().toLowerCase();
    const results: vscode.SymbolInformation[] = [];
    const visited = new Set<string>();

    const collect = (uri: vscode.Uri, parsed: ParsedDocument): void => {
      const container = parsed.theories[0]?.name ?? path.basename(uri.fsPath);
      const add = (name: string, kind: vscode.SymbolKind, range: CoreRange): void => {
        if (q && !name.toLowerCase().includes(q)) return;
        results.push(
          new vscode.SymbolInformation(name, kind, container, new vscode.Location(uri, toVsRange(range)))
        );
      };
      for (const t of parsed.theories) add(t.name, vscode.SymbolKind.Module, t.selectionRange);
      for (const fn of parsed.functions) add(`${fn.name}/${fn.arity}`, vscode.SymbolKind.Function, fn.selectionRange);
      for (const mac of parsed.macros) add(`${mac.name}/${mac.arity}`, vscode.SymbolKind.Constant, mac.selectionRange);
      for (const p of parsed.predicates) add(`${p.name}/${p.arity}`, vscode.SymbolKind.Boolean, p.selectionRange);
      for (const r of parsed.rules) if (!r.isAnonymous) add(r.name, vscode.SymbolKind.Method, r.selectionRange);
      for (const l of parsed.lemmas) add(l.name, vscode.SymbolKind.Property, l.selectionRange);
      for (const r of parsed.restrictions) add(r.name, vscode.SymbolKind.Interface, r.selectionRange);
      for (const a of parsed.axioms) add(a.name, vscode.SymbolKind.Interface, a.selectionRange);
      for (const t of parsed.tactics) add(t.name, vscode.SymbolKind.Struct, t.selectionRange);
    };

    for (const doc of vscode.workspace.textDocuments) {
      if (doc.languageId === 'tamarin') {
        visited.add(doc.uri.toString());
        collect(doc.uri, this.cache.get(doc));
      }
    }

    const files = await vscode.workspace.findFiles('**/*.{spthy,spl,spthy.tpl}', '**/node_modules/**', 100);
    for (const uri of files) {
      if (visited.has(uri.toString())) continue;
      try {
        const text = await fs.promises.readFile(uri.fsPath, 'utf8');
        collect(uri, parseTamarinDocument(text));
      } catch {
        // Ignore unreadable files
      }
    }

    return results;
  }
}

export class TamarinDefinitionProvider implements vscode.DefinitionProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideDefinition(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.Location[] | undefined {
    const parsed = this.cache.get(document);

    for (const inc of parsed.includes) {
      if (toVsRange(inc.pathRange).contains(position)) {
        const target = resolveIncludeUri(document, inc.path);
        if (target && fs.existsSync(target.fsPath)) {
          return [new vscode.Location(target, new vscode.Position(0, 0))];
        }
      }
    }

    const wordInfo = getWordAtPosition(parsed, { line: position.line, character: position.character });
    if (!wordInfo) return undefined;

    const defs = getDefinitions(parsed, wordInfo.word);
    if (defs.length === 0) return undefined;

    return defs.map((d) => new vscode.Location(document.uri, toVsRange(d.range)));
  }
}

export class TamarinReferenceProvider implements vscode.ReferenceProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideReferences(
    document: vscode.TextDocument,
    position: vscode.Position,
    context: vscode.ReferenceContext
  ): vscode.Location[] | undefined {
    const parsed = this.cache.get(document);
    const wordInfo = getWordAtPosition(parsed, { line: position.line, character: position.character });
    if (!wordInfo) return undefined;

    const refs = getReferences(parsed, wordInfo.word, context.includeDeclaration);
    return refs.map((r) => new vscode.Location(document.uri, toVsRange(r.range)));
  }
}

export class TamarinHoverProvider implements vscode.HoverProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
    const parsed = this.cache.get(document);
    const info = getHoverInfo(parsed, { line: position.line, character: position.character });
    if (!info) return undefined;
    const md = new vscode.MarkdownString(info.markdown);
    md.isTrusted = true;
    return new vscode.Hover(md, info.range ? toVsRange(info.range) : undefined);
  }
}

export class TamarinCompletionProvider implements vscode.CompletionItemProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.CompletionItem[] {
    const parsed = this.cache.get(document);
    const entries = getCompletions(parsed, { line: position.line, character: position.character });
    return entries.map((e) => {
      const item = new vscode.CompletionItem(e.label, mapCompletionKind(e.kind));
      item.detail = e.detail;
      if (e.documentation) {
        item.documentation = new vscode.MarkdownString(e.documentation);
      }
      if (e.insertText) {
        item.insertText = e.isSnippet ? new vscode.SnippetString(e.insertText) : e.insertText;
      }
      return item;
    });
  }
}

export class TamarinSignatureHelpProvider implements vscode.SignatureHelpProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideSignatureHelp(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.SignatureHelp | undefined {
    const parsed = this.cache.get(document);
    const result = getSignatureHelp(parsed, { line: position.line, character: position.character });
    if (!result) return undefined;

    const help = new vscode.SignatureHelp();
    help.activeSignature = result.activeSignature;
    help.activeParameter = result.activeParameter;
    help.signatures = result.signatures.map((s) => {
      const sig = new vscode.SignatureInformation(
        s.label,
        s.documentation ? new vscode.MarkdownString(s.documentation) : undefined
      );
      sig.parameters = s.parameters.map((p) => new vscode.ParameterInformation(p));
      return sig;
    });
    return help;
  }
}

export class TamarinFoldingRangeProvider implements vscode.FoldingRangeProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideFoldingRanges(document: vscode.TextDocument): vscode.FoldingRange[] {
    const parsed = this.cache.get(document);
    return parsed.foldingBlocks.map((b) => {
      const kind =
        b.kind === 'comment'
          ? vscode.FoldingRangeKind.Comment
          : b.kind === 'region'
            ? vscode.FoldingRangeKind.Region
            : undefined;
      return new vscode.FoldingRange(b.startLine, b.endLine, kind);
    });
  }
}

export class TamarinDocumentFormattingProvider implements vscode.DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(document: vscode.TextDocument): vscode.TextEdit[] {
    const original = document.getText();
    const formatted = formatTamarinDocument(original);
    if (formatted === original) return [];
    const lastLine = document.lineAt(Math.max(0, document.lineCount - 1));
    const fullRange = new vscode.Range(0, 0, lastLine.lineNumber, lastLine.text.length);
    return [vscode.TextEdit.replace(fullRange, formatted)];
  }
}

export class TamarinDocumentLinkProvider implements vscode.DocumentLinkProvider {
  constructor(private readonly cache: TamarinDocumentCache) {}

  provideDocumentLinks(document: vscode.TextDocument): vscode.DocumentLink[] {
    const parsed = this.cache.get(document);
    const links: vscode.DocumentLink[] = [];
    for (const inc of parsed.includes) {
      const target = resolveIncludeUri(document, inc.path);
      if (target) {
        const link = new vscode.DocumentLink(toVsRange(inc.pathRange), target);
        link.tooltip = `Open ${inc.path}`;
        links.push(link);
      }
    }
    return links;
  }
}

export class TamarinCodeLensProvider implements vscode.CodeLensProvider {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangeCodeLenses = this.onDidChangeEmitter.event;

  constructor(private readonly cache: TamarinDocumentCache) {}

  refresh(): void {
    this.onDidChangeEmitter.fire();
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    const enabled = vscode.workspace
      .getConfiguration('tamarin')
      .get<boolean>('codeLens.enabled', true);
    if (!enabled) return [];

    const parsed = this.cache.get(document);
    return getCodeLensItems(parsed).map(
      (item) =>
        new vscode.CodeLens(toVsRange(item.range), {
          title: item.title,
          command: item.command,
          arguments: item.arguments,
        })
    );
  }
}
