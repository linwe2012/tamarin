import { ParsedDocument, Range, isLowercaseFactName } from './parser';
import { BUILTIN_BY_NAME, BUILTIN_FUNCTIONS_MAP, CORE_FUNCTIONS, STANDARD_FACTS } from './tamarinData';

export type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'hint';

export interface TamarinDiagnostic {
  range: Range;
  severity: DiagnosticSeverity;
  message: string;
  code: string;
  source: 'tamarin-static' | 'tamarin-prover';
}

export interface StaticDiagnosticOptions {
  undefinedSymbols?: boolean;
  styleWarnings?: boolean;
}

const VALID_LEMMA_QUANTIFIERS = new Set(['all-traces', 'exists-trace']);

const QUANTIFIER_SUGGESTIONS: Record<string, string> = {
  'all-trace': 'all-traces',
  'alltraces': 'all-traces',
  'All-traces': 'all-traces',
  'All-trace': 'all-traces',
  'exist-trace': 'exists-trace',
  'exists-traces': 'exists-trace',
  'exist-traces': 'exists-trace',
  'existstrace': 'exists-trace',
  'Exists-trace': 'exists-trace',
  'Exist-trace': 'exists-trace',
};

const CORE_FUNC_NAMES = new Set(CORE_FUNCTIONS.map((f) => f.name));
const STANDARD_FACT_NAMES = new Set(STANDARD_FACTS.map((f) => f.name));

export function analyzeStaticDiagnostics(
  doc: ParsedDocument,
  options: StaticDiagnosticOptions = {}
): TamarinDiagnostic[] {
  const checkUndefined = options.undefinedSymbols ?? true;
  const checkStyle = options.styleWarnings ?? true;
  const diags: TamarinDiagnostic[] = [];

  // 1. Unclosed block comments
  for (const comment of doc.unclosedComments) {
    diags.push({
      range: comment.range,
      severity: 'error',
      code: 'unclosed-comment',
      message: 'Unclosed block comment `/*` (remember Tamarin block comments can be nested).',
      source: 'tamarin-static',
    });
  }

  // 2. Mismatched / unclosed delimiters
  for (const issue of doc.bracketIssues) {
    if (issue.kind === 'unclosed') {
      diags.push({
        range: issue.range,
        severity: 'error',
        code: 'unclosed-delimiter',
        message: `Unclosed \`${issue.char}\` — expected matching \`${issue.expected}\`.`,
        source: 'tamarin-static',
      });
    } else if (issue.kind === 'unexpected') {
      diags.push({
        range: issue.range,
        severity: 'error',
        code: 'unexpected-delimiter',
        message: `Unexpected closing delimiter \`${issue.char}\` with no matching opener.`,
        source: 'tamarin-static',
      });
    } else {
      diags.push({
        range: issue.range,
        severity: 'error',
        code: 'mismatched-delimiter',
        message: `Mismatched delimiter \`${issue.char}\` — expected \`${issue.expected}\`.`,
        source: 'tamarin-static',
      });
    }
  }

  // 3. Unclosed theory ... begin ... end and stray `end`
  for (const theory of doc.theories) {
    if (!theory.hasEnd) {
      diags.push({
        range: theory.selectionRange,
        severity: 'error',
        code: 'unclosed-theory',
        message: `Theory \`${theory.name}\` is missing a closing \`end\`.`,
        source: 'tamarin-static',
      });
    }
  }
  for (const strayEnd of doc.strayEnds) {
    diags.push({
      range: strayEnd,
      severity: 'error',
      code: 'stray-end',
      message: 'Unexpected `end` with no matching `theory ... begin`.',
      source: 'tamarin-static',
    });
  }

  // 4. Unknown builtins
  const declaredBuiltins = new Set<string>();
  for (const b of doc.builtins) {
    declaredBuiltins.add(b.name);
    if (!BUILTIN_BY_NAME.has(b.name)) {
      diags.push({
        range: b.range,
        severity: 'warning',
        code: 'unknown-builtin',
        message: `Unknown builtin theory \`${b.name}\`.`,
        source: 'tamarin-static',
      });
    }
  }

  // 5. Duplicate declarations
  const checkDuplicates = <T extends { name: string; selectionRange: Range }>(
    items: T[],
    kindLabel: string,
    code: string,
    ignoreName?: (item: T) => boolean
  ): void => {
    const seen = new Map<string, T>();
    for (const item of items) {
      if (ignoreName?.(item)) continue;
      const prev = seen.get(item.name);
      if (prev) {
        diags.push({
          range: item.selectionRange,
          severity: 'error',
          code,
          message: `Duplicate ${kindLabel} name \`${item.name}\` (first declared on line ${prev.selectionRange.start.line + 1}).`,
          source: 'tamarin-static',
        });
      } else {
        seen.set(item.name, item);
      }
    }
  };

  checkDuplicates(doc.rules, 'rule', 'duplicate-rule', (r) => r.isAnonymous);
  checkDuplicates(doc.lemmas, 'lemma', 'duplicate-lemma');
  checkDuplicates(doc.restrictions, 'restriction', 'duplicate-restriction');
  checkDuplicates(doc.axioms, 'axiom', 'duplicate-axiom');
  checkDuplicates(doc.macros, 'macro', 'duplicate-macro');
  checkDuplicates(doc.predicates, 'predicate', 'duplicate-predicate');
  checkDuplicates(doc.tactics, 'tactic', 'duplicate-tactic');
  checkDuplicates(doc.functions, 'function', 'duplicate-function');

  // 6. Rule checks (anonymous rule, unclosed let, lowercase facts)
  for (const rule of doc.rules) {
    if (checkStyle && rule.isAnonymous) {
      diags.push({
        range: rule.selectionRange,
        severity: 'warning',
        code: 'anonymous-rule',
        message: 'Rule is missing a name. Naming rules improves readability and proof navigation.',
        source: 'tamarin-static',
      });
    }
    if (rule.hasUnclosedLet && rule.letRange) {
      diags.push({
        range: rule.letRange,
        severity: 'error',
        code: 'missing-in',
        message: `\`let\` block in rule \`${rule.name}\` is missing matching \`in\`.`,
        source: 'tamarin-static',
      });
    }
    for (const fact of [...rule.premises, ...rule.actions, ...rule.conclusions]) {
      if (isLowercaseFactName(fact.name)) {
        diags.push({
          range: fact.nameRange,
          severity: 'warning',
          code: 'fact-uppercase',
          message: `Fact name \`${fact.name}\` must start with an uppercase letter (e.g. \`${fact.name[0].toUpperCase()}${fact.name.slice(1)}\`).`,
          source: 'tamarin-static',
        });
      }
    }
  }

  // 7. Lemma quantifier typos
  for (const lemma of doc.lemmas) {
    if (lemma.quantifier && lemma.quantifierRange && !VALID_LEMMA_QUANTIFIERS.has(lemma.quantifier)) {
      const suggestion = QUANTIFIER_SUGGESTIONS[lemma.quantifier];
      diags.push({
        range: lemma.quantifierRange,
        severity: 'warning',
        code: 'lemma-quantifier',
        message: suggestion
          ? `Invalid lemma quantifier \`${lemma.quantifier}\`. Did you mean \`${suggestion}\`?`
          : `Unexpected lemma quantifier \`${lemma.quantifier}\`. Expected \`all-traces\` or \`exists-trace\`.`,
        source: 'tamarin-static',
      });
    }
  }

  // 8. Build known callable symbol table (user functions, macros, predicates, builtins)
  const declaredCallables = new Map<string, number[]>();
  const addCallable = (name: string, arity: number): void => {
    const existing = declaredCallables.get(name) ?? [];
    if (!existing.includes(arity)) existing.push(arity);
    declaredCallables.set(name, existing);
  };

  for (const fn of doc.functions) addCallable(fn.name, fn.arity);
  for (const mac of doc.macros) addCallable(mac.name, mac.arity);
  for (const pred of doc.predicates) addCallable(pred.name, pred.arity);
  for (const cf of CORE_FUNCTIONS) addCallable(cf.name, cf.arity);
  for (const sf of STANDARD_FACTS) addCallable(sf.name, sf.arity);

  // Add functions from declared builtins
  for (const bName of declaredBuiltins) {
    const spec = BUILTIN_BY_NAME.get(bName);
    if (!spec) continue;
    for (const fn of spec.functions) {
      addCallable(fn.name, fn.arity);
    }
    // bilinear-pairing implies diffie-hellman
    if (bName === 'bilinear-pairing') {
      const dh = BUILTIN_BY_NAME.get('diffie-hellman');
      if (dh) {
        for (const fn of dh.functions) addCallable(fn.name, fn.arity);
      }
    }
  }

  // Skip undefined-symbol checks if file uses #include (symbols may live in included files)
  if (checkUndefined && !doc.hasIncludes) {
    const seenFactNames = new Set(doc.facts.map((f) => f.name));
    for (const call of doc.calls) {
      if (call.localScope.includes(call.name)) continue;

      // Uppercase calls in formulas could be action facts or predicates; skip if known fact name
      if (call.context === 'formula' && seenFactNames.has(call.name)) {
        continue;
      }

      const arities = declaredCallables.get(call.name);
      if (arities) {
        if (!arities.includes(call.arity)) {
          diags.push({
            range: call.nameRange,
            severity: 'warning',
            code: 'arity-mismatch',
            message: `\`${call.name}\` called with ${call.arity} argument(s), expected ${arities.join(' or ')}.`,
            source: 'tamarin-static',
          });
        }
        continue;
      }

      // Check if it's a builtin function whose builtin theory wasn't imported
      const builtinSpecs = BUILTIN_FUNCTIONS_MAP.get(call.name);
      if (builtinSpecs && builtinSpecs.length > 0) {
        const needed = Array.from(
          new Set(builtinSpecs.map((s) => s.builtin).filter((b): b is string => Boolean(b)))
        );
        if (needed.length > 0 && !CORE_FUNC_NAMES.has(call.name) && !STANDARD_FACT_NAMES.has(call.name)) {
          diags.push({
            range: call.nameRange,
            severity: 'warning',
            code: 'missing-builtin',
            message: `Function \`${call.name}\` requires \`builtins: ${needed.join('` or `')}\`.`,
            source: 'tamarin-static',
          });
        }
        continue;
      }

      // Unknown lowercase function/macro call (avoid flagging user-defined uppercase facts in formulas/actions)
      if (call.context === 'formula' && /^[A-Z]/.test(call.name)) {
        continue;
      }
      diags.push({
        range: call.nameRange,
        severity: 'warning',
        code: 'undefined-symbol',
        message: `Undefined function or macro \`${call.name}/${call.arity}\`.`,
        source: 'tamarin-static',
      });
    }
  }

  return diags;
}

export interface ParsedCliResult {
  diagnostics: TamarinDiagnostic[];
  lemmaResults: Array<{ name: string; status: 'verified' | 'falsified' | 'incomplete'; steps?: string }>;
  wellFormednessWarnings: string[];
}

/**
 * Parses stdout/stderr from `tamarin-prover` into structured diagnostics and lemma results.
 */
export function parseTamarinCliOutput(output: string): ParsedCliResult {
  const diagnostics: TamarinDiagnostic[] = [];
  const lemmaResults: ParsedCliResult['lemmaResults'] = [];
  const wellFormednessWarnings: string[] = [];

  const lines = output.split(/\r?\n/);

  // Parsec error format:
  // "path/to/file.spthy" (line 12, column 5):
  // unexpected "foo"
  // expecting ...
  const parsecRe = /^"[^"]*"\s*\(line\s+(\d+),\s*column\s+(\d+)\):(.*)$/i;
  // Alternative format: path/file.spthy:12:5: error: ...
  const colonRe = /^[^:\n]+:(\d+):(\d+):\s*(error|warning)?:?\s*(.+)$/i;
  // Lemma result line:
  //   secrecy (all-traces): verified (12 steps)
  //   executable (exists-trace): falsified - found trace (5 steps)
  //   auth (all-traces): analysis incomplete (10 steps)
  const lemmaResultRe =
    /^\s*([A-Za-z_][A-Za-z0-9_']*)\s*\([^)]+\):\s*(verified|falsified|analysis incomplete)(?:.*?\((\d+\s*steps?)\))?/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const pm = parsecRe.exec(line);
    if (pm) {
      const lineNum = Math.max(0, parseInt(pm[1], 10) - 1);
      const colNum = Math.max(0, parseInt(pm[2], 10) - 1);
      const details: string[] = [];
      if (pm[3].trim()) details.push(pm[3].trim());
      // Gather subsequent indented / Parsec explanation lines
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== '' && !parsecRe.test(lines[j]) && !/^WARNING:/i.test(lines[j])) {
        details.push(lines[j].trim());
        j++;
      }
      diagnostics.push({
        range: {
          start: { line: lineNum, character: colNum },
          end: { line: lineNum, character: colNum + 1 },
        },
        severity: 'error',
        code: 'tamarin-parse-error',
        message: details.join(' ') || 'Parse error reported by tamarin-prover.',
        source: 'tamarin-prover',
      });
      i = j - 1;
      continue;
    }

    const cm = colonRe.exec(line);
    if (cm && !/https?:/.test(line)) {
      const lineNum = Math.max(0, parseInt(cm[1], 10) - 1);
      const colNum = Math.max(0, parseInt(cm[2], 10) - 1);
      const sev: DiagnosticSeverity = (cm[3] ?? '').toLowerCase() === 'warning' ? 'warning' : 'error';
      diagnostics.push({
        range: {
          start: { line: lineNum, character: colNum },
          end: { line: lineNum, character: colNum + 1 },
        },
        severity: sev,
        code: 'tamarin-cli',
        message: cm[4].trim(),
        source: 'tamarin-prover',
      });
      continue;
    }

    if (/^\s*WARNING:/i.test(line)) {
      const msg = line.replace(/^\s*WARNING:\s*/i, '').trim();
      wellFormednessWarnings.push(msg);
      diagnostics.push({
        range: {
          start: { line: 0, character: 0 },
          end: { line: 0, character: 1 },
        },
        severity: 'warning',
        code: 'tamarin-warning',
        message: msg,
        source: 'tamarin-prover',
      });
      continue;
    }

    const lm = lemmaResultRe.exec(line);
    if (lm) {
      const rawStatus = lm[2].toLowerCase();
      const status =
        rawStatus === 'verified' ? 'verified' : rawStatus === 'falsified' ? 'falsified' : 'incomplete';
      lemmaResults.push({
        name: lm[1],
        status,
        steps: lm[3],
      });
    }
  }

  return { diagnostics, lemmaResults, wellFormednessWarnings };
}
