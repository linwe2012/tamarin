import * as vscode from 'vscode';
import { analyzeStaticDiagnostics } from '../core/diagnostics';
import { TamarinCliRunner } from './cli';
import {
  TamarinCodeLensProvider,
  TamarinCompletionProvider,
  TamarinDefinitionProvider,
  TamarinDocumentCache,
  TamarinDocumentFormattingProvider,
  TamarinDocumentLinkProvider,
  TamarinDocumentSymbolProvider,
  TamarinFoldingRangeProvider,
  TamarinHoverProvider,
  TamarinReferenceProvider,
  TamarinSignatureHelpProvider,
  TamarinWorkspaceSymbolProvider,
  toVsRange,
} from './providers';

const SELECTOR: vscode.DocumentSelector = { language: 'tamarin' };

function runStaticDiagnostics(
  doc: vscode.TextDocument,
  cache: TamarinDocumentCache,
  collection: vscode.DiagnosticCollection
): void {
  if (doc.languageId !== 'tamarin') return;

  const cfg = vscode.workspace.getConfiguration('tamarin.diagnostics');
  const enabled = cfg.get<boolean>('enabled', true);
  if (!enabled) {
    collection.delete(doc.uri);
    return;
  }

  const parsed = cache.get(doc);
  const diags = analyzeStaticDiagnostics(parsed, {
    undefinedSymbols: cfg.get<boolean>('undefinedSymbols', true),
    styleWarnings: cfg.get<boolean>('styleWarnings', true),
  });

  collection.set(
    doc.uri,
    diags.map((d) => {
      const severity =
        d.severity === 'error'
          ? vscode.DiagnosticSeverity.Error
          : d.severity === 'warning'
            ? vscode.DiagnosticSeverity.Warning
            : d.severity === 'info'
              ? vscode.DiagnosticSeverity.Information
              : vscode.DiagnosticSeverity.Hint;
      const diag = new vscode.Diagnostic(toVsRange(d.range), d.message, severity);
      diag.source = d.source;
      diag.code = d.code;
      return diag;
    })
  );
}

export function activate(context: vscode.ExtensionContext): void {
  const cache = new TamarinDocumentCache();
  const staticDiagnostics = vscode.languages.createDiagnosticCollection('tamarin-static');
  const cliDiagnostics = vscode.languages.createDiagnosticCollection('tamarin-prover');
  const output = vscode.window.createOutputChannel('Tamarin Prover');
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.text = '$(shield) Tamarin';
  statusBar.tooltip = 'Tamarin Prover support active (click to check active theory)';
  statusBar.command = 'tamarin.checkTheory';

  const cli = new TamarinCliRunner(output, cliDiagnostics, statusBar);
  const codeLensProvider = new TamarinCodeLensProvider(cache);

  const updateStatusBarVisibility = (): void => {
    const active = vscode.window.activeTextEditor?.document;
    if (active && active.languageId === 'tamarin') {
      statusBar.show();
    } else {
      statusBar.hide();
    }
  };
  updateStatusBarVisibility();

  context.subscriptions.push(
    staticDiagnostics,
    cliDiagnostics,
    output,
    statusBar,
    vscode.window.onDidChangeActiveTextEditor(updateStatusBarVisibility),
    vscode.languages.registerDocumentSymbolProvider(SELECTOR, new TamarinDocumentSymbolProvider(cache)),
    vscode.languages.registerWorkspaceSymbolProvider(new TamarinWorkspaceSymbolProvider(cache)),
    vscode.languages.registerDefinitionProvider(SELECTOR, new TamarinDefinitionProvider(cache)),
    vscode.languages.registerReferenceProvider(SELECTOR, new TamarinReferenceProvider(cache)),
    vscode.languages.registerHoverProvider(SELECTOR, new TamarinHoverProvider(cache)),
    vscode.languages.registerCompletionItemProvider(
      SELECTOR,
      new TamarinCompletionProvider(cache),
      ':',
      '~',
      '$',
      '#',
      '!'
    ),
    vscode.languages.registerSignatureHelpProvider(
      SELECTOR,
      new TamarinSignatureHelpProvider(cache),
      '(',
      ','
    ),
    vscode.languages.registerFoldingRangeProvider(SELECTOR, new TamarinFoldingRangeProvider(cache)),
    vscode.languages.registerDocumentFormattingEditProvider(
      SELECTOR,
      new TamarinDocumentFormattingProvider()
    ),
    vscode.languages.registerDocumentLinkProvider(SELECTOR, new TamarinDocumentLinkProvider(cache)),
    vscode.languages.registerCodeLensProvider(SELECTOR, codeLensProvider)
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('tamarin.checkTheory', () => cli.runCheck(false, false)),
    vscode.commands.registerCommand('tamarin.parseCheck', () => cli.runCheck(true, false)),
    vscode.commands.registerCommand('tamarin.proveLemma', (lemmaName?: string) =>
      cli.proveLemma(lemmaName)
    ),
    vscode.commands.registerCommand('tamarin.interactive', () => cli.launchInteractive()),
    vscode.commands.registerCommand('tamarin.showOutput', () => output.show(true)),
    vscode.commands.registerCommand('tamarin.clearDiagnostics', () => cli.clearDiagnostics())
  );

  const timers = new Map<string, NodeJS.Timeout>();
  const scheduleDiagnostics = (doc: vscode.TextDocument): void => {
    const key = doc.uri.toString();
    const prev = timers.get(key);
    if (prev) clearTimeout(prev);
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        runStaticDiagnostics(doc, cache, staticDiagnostics);
      }, 200)
    );
  };

  for (const doc of vscode.workspace.textDocuments) {
    runStaticDiagnostics(doc, cache, staticDiagnostics);
  }

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument((doc) => {
      runStaticDiagnostics(doc, cache, staticDiagnostics);
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.languageId === 'tamarin') {
        scheduleDiagnostics(event.document);
      }
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      const key = doc.uri.toString();
      const prev = timers.get(key);
      if (prev) clearTimeout(prev);
      timers.delete(key);
      cache.delete(doc.uri);
      staticDiagnostics.delete(doc.uri);
      cliDiagnostics.delete(doc.uri);
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.languageId !== 'tamarin') return;
      const autoCheck = vscode.workspace
        .getConfiguration('tamarin')
        .get<boolean>('autoCheck', false);
      if (autoCheck) {
        void cli.runCheck(false, true);
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('tamarin.diagnostics')) {
        for (const doc of vscode.workspace.textDocuments) {
          runStaticDiagnostics(doc, cache, staticDiagnostics);
        }
      }
      if (event.affectsConfiguration('tamarin.codeLens')) {
        codeLensProvider.refresh();
      }
    })
  );
}

export function deactivate(): void {
  // All disposables are cleaned up via context.subscriptions
}
