import { spawn } from 'node:child_process';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { parseTamarinCliOutput, TamarinDiagnostic } from '../core/diagnostics';
import { parseTamarinDocument, Range as CoreRange } from '../core/parser';

const INSTALL_URL = 'https://tamarin-prover.com/manual/master/book/002_installation.html';

function toVsRange(r: CoreRange): vscode.Range {
  return new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
}

function toVsDiagnostic(d: TamarinDiagnostic): vscode.Diagnostic {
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
}

export class TamarinCliRunner {
  private interactiveTerminal: vscode.Terminal | undefined;

  constructor(
    private readonly output: vscode.OutputChannel,
    private readonly cliDiagnostics: vscode.DiagnosticCollection,
    private readonly statusBar?: vscode.StatusBarItem
  ) {}

  private setStatus(text: string, tooltip?: string): void {
    if (!this.statusBar) return;
    this.statusBar.text = text;
    if (tooltip !== undefined) this.statusBar.tooltip = tooltip;
  }

  private getConfig(): { exe: string; extraArgs: string[]; port: number; interactiveArgs: string[] } {
    const cfg = vscode.workspace.getConfiguration('tamarin');
    return {
      exe: cfg.get<string>('executablePath', 'tamarin-prover') || 'tamarin-prover',
      extraArgs: cfg.get<string[]>('extraArgs', []),
      port: cfg.get<number>('interactive.port', 3001),
      interactiveArgs: cfg.get<string[]>('interactive.extraArgs', []),
    };
  }

  private showMissingBinaryMessage(exe: string): void {
    vscode.window
      .showWarningMessage(
        `Could not find \`${exe}\`. Install Tamarin Prover or configure \`tamarin.executablePath\`. Built-in editing, outline, hover, completion, signature help, navigation, and static diagnostics still work without it.`,
        'Installation Guide',
        'Open Settings'
      )
      .then((choice) => {
        if (choice === 'Installation Guide') {
          vscode.env.openExternal(vscode.Uri.parse(INSTALL_URL));
        } else if (choice === 'Open Settings') {
          vscode.commands.executeCommand('workbench.action.openSettings', 'tamarin.executablePath');
        }
      });
  }

  private async ensureSavedDocument(editor?: vscode.TextEditor): Promise<vscode.TextDocument | undefined> {
    const doc = editor?.document ?? vscode.window.activeTextEditor?.document;
    if (!doc || doc.languageId !== 'tamarin') {
      vscode.window.showInformationMessage('Open a Tamarin (.spthy/.spl) file first.');
      return undefined;
    }
    if (doc.isDirty) {
      await doc.save();
    }
    if (doc.uri.scheme !== 'file') {
      vscode.window.showWarningMessage('Save the file to disk before running tamarin-prover.');
      return undefined;
    }
    return doc;
  }

  async runCheck(parseOnly = false, quietIfMissing = false): Promise<void> {
    const doc = await this.ensureSavedDocument();
    if (!doc) return;

    const { exe, extraArgs } = this.getConfig();
    const args = parseOnly
      ? ['--parse-only', ...extraArgs, doc.uri.fsPath]
      : [...extraArgs, doc.uri.fsPath];

    await this.execCommand(
      doc,
      exe,
      args,
      parseOnly ? 'Parsing Tamarin theory...' : 'Checking Tamarin theory...',
      quietIfMissing
    );
  }

  async proveLemma(lemmaArg?: string): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    const doc = await this.ensureSavedDocument(editor);
    if (!doc) return;

    const parsed = parseTamarinDocument(doc.getText());
    let lemmaName = lemmaArg;

    if (!lemmaName && editor) {
      const line = editor.selection.active.line;
      const atCursor = parsed.lemmas.find(
        (l) => line >= l.range.start.line && line <= l.range.end.line
      );
      lemmaName = atCursor?.name;
    }

    if (!lemmaName) {
      if (parsed.lemmas.length === 0) {
        vscode.window.showInformationMessage('No lemmas found in the active theory.');
        return;
      }
      const picked = await vscode.window.showQuickPick(
        parsed.lemmas.map((l) => ({
          label: l.name,
          description: [l.quantifier, ...l.attributes].filter(Boolean).join(', '),
        })),
        { placeHolder: 'Select a lemma to prove with tamarin-prover' }
      );
      lemmaName = picked?.label;
    }

    if (!lemmaName) return;

    const { exe, extraArgs } = this.getConfig();
    const args = [`--prove=${lemmaName}`, ...extraArgs, doc.uri.fsPath];
    await this.execCommand(doc, exe, args, `Proving lemma ${lemmaName}...`, false);
  }

  async launchInteractive(): Promise<void> {
    const doc = vscode.window.activeTextEditor?.document;
    const { exe, port, interactiveArgs } = this.getConfig();
    const target =
      doc && doc.languageId === 'tamarin' && doc.uri.scheme === 'file'
        ? path.dirname(doc.uri.fsPath)
        : vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '.';

    if (this.interactiveTerminal) {
      this.interactiveTerminal.dispose();
    }
    this.interactiveTerminal = vscode.window.createTerminal('Tamarin Interactive');
    this.interactiveTerminal.show();

    const quote = (s: string): string => (/\s/.test(s) ? `"${s}"` : s);
    const cmd = [quote(exe), 'interactive', `--port=${port}`, ...interactiveArgs.map(quote), quote(target)].join(' ');
    this.interactiveTerminal.sendText(cmd);
    vscode.window.showInformationMessage(
      `Launching Tamarin Interactive UI on http://127.0.0.1:${port}`
    );
  }

  clearDiagnostics(): void {
    this.cliDiagnostics.clear();
  }

  private async execCommand(
    doc: vscode.TextDocument,
    exe: string,
    args: string[],
    title: string,
    quietIfMissing: boolean
  ): Promise<void> {
    this.output.clear();
    this.output.appendLine(`> ${exe} ${args.join(' ')}`);
    this.output.appendLine('');
    this.setStatus('$(sync~spin) Tamarin', title);

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title,
        cancellable: true,
      },
      async (_progress, token) => {
        return new Promise<void>((resolve) => {
          let combined = '';
          let failedToSpawn = false;

          const proc = spawn(exe, args, {
            cwd: path.dirname(doc.uri.fsPath),
          });

          const cancelSub = token.onCancellationRequested(() => {
            proc.kill();
            this.output.appendLine('\n[Cancelled by user]');
          });

          proc.stdout.on('data', (chunk: Buffer) => {
            const text = chunk.toString();
            combined += text;
            this.output.append(text);
          });

          proc.stderr.on('data', (chunk: Buffer) => {
            const text = chunk.toString();
            combined += text;
            this.output.append(text);
          });

          proc.on('error', (err: NodeJS.ErrnoException) => {
            cancelSub.dispose();
            failedToSpawn = true;
            this.output.appendLine(`Error running ${exe}: ${err.message}`);
            this.setStatus('$(shield) Tamarin', 'Tamarin Prover support active');
            if (err.code === 'ENOENT') {
              if (!quietIfMissing) this.showMissingBinaryMessage(exe);
            } else if (!quietIfMissing) {
              vscode.window.showErrorMessage(`Failed to run ${exe}: ${err.message}`);
            }
            resolve();
          });

          proc.on('close', (code) => {
            cancelSub.dispose();
            if (failedToSpawn) return;

            this.output.appendLine(`\n[Exited with code ${code}]`);
            const parsed = parseTamarinCliOutput(combined);
            this.cliDiagnostics.set(doc.uri, parsed.diagnostics.map(toVsDiagnostic));
            this.setStatus(
              code === 0 ? '$(pass) Tamarin' : '$(error) Tamarin',
              `Last tamarin-prover run exited with code ${code}`
            );

            if (parsed.lemmaResults.length > 0) {
              const summary = parsed.lemmaResults
                .map((r) => `${r.name}: ${r.status}${r.steps ? ` (${r.steps})` : ''}`)
                .join(' | ');
              vscode.window.showInformationMessage(`Tamarin: ${summary}`);
            } else if (code === 0) {
              vscode.window.showInformationMessage(
                parsed.wellFormednessWarnings.length > 0
                  ? `Tamarin check finished with ${parsed.wellFormednessWarnings.length} warning(s).`
                  : 'Tamarin check succeeded.'
              );
            } else if (!token.isCancellationRequested) {
              vscode.window
                .showErrorMessage(
                  `Tamarin exited with code ${code}. See "Tamarin Prover" output for details.`,
                  'Show Output'
                )
                .then((choice) => {
                  if (choice === 'Show Output') this.output.show(true);
                });
            }
            resolve();
          });
        });
      }
    );
  }
}
