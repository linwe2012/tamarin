import { ParsedDocument, Position, Range, positionToOffset } from './parser';
import {
  BUILTIN_BY_NAME,
  BUILTIN_FUNCTIONS_MAP,
  BUILTIN_THEORIES,
  CORE_FUNCTIONS,
  KEYWORD_DOCS,
  LEMMA_ATTRIBUTES,
  STANDARD_FACTS,
} from './tamarinData';

export interface HoverResult {
  markdown: string;
  range?: Range;
}

export type CompletionKind =
  | 'keyword'
  | 'function'
  | 'macro'
  | 'predicate'
  | 'fact'
  | 'rule'
  | 'lemma'
  | 'restriction'
  | 'tactic'
  | 'builtin'
  | 'attribute'
  | 'operator';

export interface CompletionEntry {
  label: string;
  kind: CompletionKind;
  detail: string;
  documentation?: string;
  insertText?: string;
  isSnippet?: boolean;
}

export interface SignatureEntry {
  label: string;
  documentation?: string;
  parameters: string[];
}

export interface SignatureHelpResult {
  signatures: SignatureEntry[];
  activeSignature: number;
  activeParameter: number;
}

export interface SymbolLocation {
  range: Range;
  kind: 'function' | 'macro' | 'predicate' | 'rule' | 'lemma' | 'restriction' | 'axiom' | 'tactic' | 'theory' | 'fact' | 'call' | 'identifier';
  name: string;
}

export interface OutlineNode {
  name: string;
  detail: string;
  kind: 'theory' | 'function' | 'equation' | 'macro' | 'predicate' | 'rule' | 'lemma' | 'restriction' | 'axiom' | 'tactic' | 'section';
  range: Range;
  selectionRange: Range;
  children: OutlineNode[];
}

export interface CodeLensItem {
  range: Range;
  title: string;
  command: string;
  arguments: string[];
}

export function getWordAtPosition(
  doc: ParsedDocument,
  pos: Position
): { word: string; range: Range } | undefined {
  const offset = positionToOffset(doc.lineStarts, pos);
  const text = doc.text;

  const isWordChar = (ch: string): boolean => /[A-Za-z0-9_'-]/.test(ch);
  const isIdentChar = (ch: string): boolean => /[A-Za-z0-9_']/.test(ch);

  // First try identifier characters
  let start = offset;
  let end = offset;
  while (start > 0 && isIdentChar(text[start - 1])) start--;
  while (end < text.length && isIdentChar(text[end])) end++;

  // If on a hyphenated builtin/quantifier like `symmetric-encryption` or `all-traces`
  if (start < end) {
    let hStart = start;
    let hEnd = end;
    while (hStart > 0 && isWordChar(text[hStart - 1])) hStart--;
    while (hEnd < text.length && isWordChar(text[hEnd])) hEnd++;
    const hyphenWord = text.slice(hStart, hEnd);
    if (
      BUILTIN_BY_NAME.has(hyphenWord) ||
      KEYWORD_DOCS[hyphenWord]
    ) {
      start = hStart;
      end = hEnd;
    }
  }

  if (start === end) return undefined;
  const word = text.slice(start, end);
  return {
    word,
    range: {
      start: { line: pos.line, character: pos.character - (offset - start) },
      end: { line: pos.line, character: pos.character + (end - offset) },
    },
  };
}

export function getHoverInfo(doc: ParsedDocument, pos: Position): HoverResult | undefined {
  const found = getWordAtPosition(doc, pos);
  if (!found) return undefined;
  const { word, range } = found;

  // 1. User-defined function
  const fn = doc.functions.find((f) => f.name === word);
  if (fn) {
    const mods = fn.modifiers.length ? ` [${fn.modifiers.join(', ')}]` : '';
    const eqs = doc.equations.filter((e) => new RegExp(`\\b${escapeRegex(word)}\\b`).test(e.text));
    const lines = [`\`\`\`tamarin\nfunctions: ${fn.name}/${fn.arity}${mods}\n\`\`\``, `User-defined function symbol (arity ${fn.arity}).`];
    if (eqs.length > 0) {
      lines.push('', '**Equations:**', ...eqs.slice(0, 5).map((e) => `- \`${e.text}\``));
    }
    return { markdown: lines.join('\n'), range };
  }

  // 2. User-defined macro
  const mac = doc.macros.find((m) => m.name === word);
  if (mac) {
    return {
      markdown: `\`\`\`tamarin\nmacros: ${mac.name}(${mac.params.join(', ')}) = ${mac.body}\n\`\`\`\nUser-defined macro (arity ${mac.arity}).`,
      range,
    };
  }

  // 3. User-defined predicate
  const pred = doc.predicates.find((p) => p.name === word);
  if (pred) {
    return {
      markdown: `\`\`\`tamarin\npredicates: ${pred.name}(${pred.params.join(', ')}) <=> ${pred.body}\n\`\`\`\nUser-defined predicate (arity ${pred.arity}).`,
      range,
    };
  }

  // 4. User-defined rule
  const rule = doc.rules.find((r) => !r.isAnonymous && r.name === word);
  if (rule) {
    const prem = rule.premises.map((f) => (f.persistent ? `!${f.name}` : f.name)).join(', ');
    const acts = rule.actions.map((f) => f.name).join(', ');
    const conc = rule.conclusions.map((f) => (f.persistent ? `!${f.name}` : f.name)).join(', ');
    return {
      markdown: `\`\`\`tamarin\nrule ${rule.name}: [${prem}] --[${acts}]-> [${conc}]\n\`\`\`\nMultiset rewriting rule (line ${rule.selectionRange.start.line + 1}).`,
      range,
    };
  }

  // 5. Lemma / Restriction / Axiom
  const lemma = [...doc.lemmas, ...doc.restrictions, ...doc.axioms].find((l) => l.name === word);
  if (lemma) {
    const attrs = lemma.attributes.length ? ` [${lemma.attributes.join(', ')}]` : '';
    const quant = lemma.quantifier ? ` ${lemma.quantifier}` : '';
    const preview = lemma.formula.length > 180 ? lemma.formula.slice(0, 177) + '...' : lemma.formula;
    return {
      markdown: `\`\`\`tamarin\n${lemma.kind} ${lemma.name}${attrs}:${quant}\n  "${preview}"\n\`\`\`\nDeclared on line ${lemma.selectionRange.start.line + 1}.`,
      range,
    };
  }

  // 6. Tactic
  const tactic = doc.tactics.find((t) => t.name === word);
  if (tactic) {
    return {
      markdown: `\`\`\`tamarin\ntactic: ${tactic.name}\n\`\`\`\nCustom proof tactic (line ${tactic.selectionRange.start.line + 1}).`,
      range,
    };
  }

  // 7. Builtin theory name
  const builtin = BUILTIN_BY_NAME.get(word);
  if (builtin) {
    const parts = [`**Builtin theory \`${builtin.name}\`**`, '', builtin.description];
    if (builtin.functions.length) {
      parts.push('', '**Provides:** ' + builtin.functions.map((f) => `\`${f.name}/${f.arity}\``).join(', '));
    }
    if (builtin.equations.length) {
      parts.push('', '**Equations:**', ...builtin.equations.map((e) => `- \`${e}\``));
    }
    return { markdown: parts.join('\n'), range };
  }

  // 8. Builtin function or standard fact
  const builtinFns = BUILTIN_FUNCTIONS_MAP.get(word);
  if (builtinFns && builtinFns.length > 0) {
    const primary = builtinFns[0];
    const parts = [`\`\`\`tamarin\n${primary.signature}\n\`\`\``, primary.description];
    if (primary.builtin) {
      parts.push('', `_Requires:_ \`builtins: ${primary.builtin}\``);
    }
    if (primary.equations && primary.equations.length > 0) {
      parts.push('', '**Equations:**', ...primary.equations.map((e) => `- \`${e}\``));
    }
    return { markdown: parts.join('\n'), range };
  }

  // 9. Keyword / operator / attribute doc
  const kw = KEYWORD_DOCS[word];
  if (kw) {
    return {
      markdown: `\`\`\`tamarin\n${kw.detail}\n\`\`\`\n${kw.description}`,
      range,
    };
  }

  // 10. User-defined state/action fact summary
  const factMatches = doc.facts.filter((f) => f.name === word);
  if (factMatches.length > 0) {
    const arities = Array.from(new Set(factMatches.map((f) => f.arity))).join(' or ');
    const actionCount = factMatches.filter((f) => f.kind === 'action').length;
    const stateCount = factMatches.filter((f) => f.kind === 'premise' || f.kind === 'conclusion').length;
    const formulaCount = factMatches.filter((f) => f.kind === 'formula').length;
    const kindLabel = actionCount > 0 && stateCount === 0 ? 'Action fact' : stateCount > 0 ? 'State/Action fact' : 'Fact';
    const isPersistent = factMatches.some((f) => f.persistent);
    return {
      markdown: `**${kindLabel}** \`${isPersistent ? '!' : ''}${word}/${arities}\`\n\nUsed ${factMatches.length} time(s) (${stateCount} premise/conclusion, ${actionCount} action, ${formulaCount} formula).`,
      range,
    };
  }

  return undefined;
}

export function getCompletions(doc: ParsedDocument, pos: Position): CompletionEntry[] {
  const lineStart = doc.lineStarts[Math.min(pos.line, doc.lineStarts.length - 1)] ?? 0;
  const lineText = doc.text.slice(lineStart, positionToOffset(doc.lineStarts, pos));
  const items: CompletionEntry[] = [];
  const seen = new Set<string>();

  const push = (entry: CompletionEntry): void => {
    const key = `${entry.kind}:${entry.label}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(entry);
  };

  // Context 1: after `builtins:`
  if (/\bbuiltins\s*:\s*[^;]*$/.test(lineText)) {
    for (const b of BUILTIN_THEORIES) {
      push({
        label: b.name,
        kind: 'builtin',
        detail: 'Tamarin builtin theory',
        documentation: b.description,
      });
    }
    return items;
  }

  // Context 2: inside lemma attributes `[...]`
  if (/\blemma\s+[A-Za-z0-9_']*\s*\[[^\]]*$/.test(lineText)) {
    for (const attr of LEMMA_ATTRIBUTES) {
      push({
        label: attr,
        kind: 'attribute',
        detail: 'lemma attribute',
        documentation: KEYWORD_DOCS[attr.replace(/=$/, '')]?.description,
      });
    }
    return items;
  }

  // Keywords & operators
  for (const kw of Object.values(KEYWORD_DOCS)) {
    push({
      label: kw.name,
      kind: kw.kind === 'operator' ? 'operator' : kw.kind === 'attribute' ? 'attribute' : 'keyword',
      detail: kw.detail,
      documentation: kw.description,
    });
  }

  // Standard facts with parameter snippets
  for (const sf of STANDARD_FACTS) {
    const placeholders = sf.params.map((p, i) => `\${${i + 1}:${p}}`).join(', ');
    push({
      label: sf.name,
      kind: 'fact',
      detail: `${sf.signature} (built-in fact)`,
      documentation: sf.description,
      insertText: `${sf.name}(${placeholders})`,
      isSnippet: true,
    });
  }

  // Core & builtin functions
  const activeBuiltins = new Set(doc.builtins.map((b) => b.name));
  const builtinFnList = [...CORE_FUNCTIONS];
  for (const b of BUILTIN_THEORIES) {
    if (activeBuiltins.size === 0 || activeBuiltins.has(b.name) || (b.name === 'diffie-hellman' && activeBuiltins.has('bilinear-pairing'))) {
      builtinFnList.push(...b.functions);
    }
  }
  for (const fn of builtinFnList) {
    const placeholders = fn.params.map((p, i) => `\${${i + 1}:${p}}`).join(', ');
    push({
      label: fn.name,
      kind: 'function',
      detail: fn.builtin ? `${fn.signature} (${fn.builtin})` : fn.signature,
      documentation: fn.description,
      insertText: fn.arity > 0 ? `${fn.name}(${placeholders})` : fn.name,
      isSnippet: fn.arity > 0,
    });
  }

  // User-defined functions
  for (const fn of doc.functions) {
    const placeholders = Array.from({ length: fn.arity }, (_, i) => `\${${i + 1}:x${i + 1}}`).join(', ');
    push({
      label: fn.name,
      kind: 'function',
      detail: `${fn.name}/${fn.arity}${fn.isPrivate ? ' [private]' : ''}`,
      documentation: 'User-defined function symbol',
      insertText: fn.arity > 0 ? `${fn.name}(${placeholders})` : fn.name,
      isSnippet: fn.arity > 0,
    });
  }

  // User-defined macros
  for (const mac of doc.macros) {
    const placeholders = mac.params.map((p, i) => `\${${i + 1}:${p}}`).join(', ');
    push({
      label: mac.name,
      kind: 'macro',
      detail: `${mac.name}(${mac.params.join(', ')}) = ${mac.body}`,
      documentation: 'User-defined macro',
      insertText: `${mac.name}(${placeholders})`,
      isSnippet: true,
    });
  }

  // User-defined predicates
  for (const pred of doc.predicates) {
    const placeholders = pred.params.map((p, i) => `\${${i + 1}:${p}}`).join(', ');
    push({
      label: pred.name,
      kind: 'predicate',
      detail: `${pred.name}(${pred.params.join(', ')})`,
      documentation: pred.body,
      insertText: `${pred.name}(${placeholders})`,
      isSnippet: true,
    });
  }

  // User-defined facts (unique by name)
  const factArity = new Map<string, number>();
  for (const f of doc.facts) {
    if (!factArity.has(f.name)) factArity.set(f.name, f.arity);
  }
  for (const [name, arity] of factArity) {
    if (STANDARD_FACTS.some((s) => s.name === name)) continue;
    const placeholders = Array.from({ length: arity }, (_, i) => `\${${i + 1}:x${i + 1}}`).join(', ');
    push({
      label: name,
      kind: 'fact',
      detail: `${name}/${arity} (fact)`,
      insertText: arity > 0 ? `${name}(${placeholders})` : name,
      isSnippet: arity > 0,
    });
  }

  // Rules, lemmas, restrictions, tactics
  for (const r of doc.rules) {
    if (!r.isAnonymous) push({ label: r.name, kind: 'rule', detail: 'rule' });
  }
  for (const l of doc.lemmas) {
    push({ label: l.name, kind: 'lemma', detail: `lemma${l.quantifier ? ` (${l.quantifier})` : ''}` });
  }
  for (const r of doc.restrictions) {
    push({ label: r.name, kind: 'restriction', detail: 'restriction' });
  }
  for (const t of doc.tactics) {
    push({ label: t.name, kind: 'tactic', detail: 'tactic' });
  }

  return items;
}

export function getSignatureHelp(
  doc: ParsedDocument,
  pos: Position
): SignatureHelpResult | undefined {
  const offset = positionToOffset(doc.lineStarts, pos);
  const text = doc.text;

  // Walk backward to find the nearest unmatched '(' and count top-level commas
  let parenDepth = 0;
  let angleDepth = 0;
  let bracketDepth = 0;
  let commaCount = 0;
  let openParen = -1;

  for (let i = offset - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ')') parenDepth++;
    else if (ch === '(') {
      if (parenDepth === 0) {
        openParen = i;
        break;
      }
      parenDepth--;
    } else if (ch === '>') angleDepth++;
    else if (ch === '<') angleDepth = Math.max(0, angleDepth - 1);
    else if (ch === ']') bracketDepth++;
    else if (ch === '[') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ',' && parenDepth === 0 && angleDepth === 0 && bracketDepth === 0) {
      commaCount++;
    } else if (ch === '\n' && i < offset - 200) {
      break;
    }
  }

  if (openParen === -1) return undefined;

  let nameEnd = openParen;
  while (nameEnd > 0 && /\s/.test(text[nameEnd - 1])) nameEnd--;
  let nameStart = nameEnd;
  while (nameStart > 0 && /[A-Za-z0-9_']/.test(text[nameStart - 1])) nameStart--;
  if (nameStart === nameEnd) return undefined;

  const name = text.slice(nameStart, nameEnd);
  const signatures: SignatureEntry[] = [];

  // Builtin / standard fact signatures
  const builtins = BUILTIN_FUNCTIONS_MAP.get(name);
  if (builtins) {
    const seenSig = new Set<string>();
    for (const b of builtins) {
      if (seenSig.has(b.signature)) continue;
      seenSig.add(b.signature);
      signatures.push({
        label: b.signature,
        documentation: b.description + (b.builtin ? ` (requires \`${b.builtin}\`)` : ''),
        parameters: b.params,
      });
    }
  }

  // User-defined functions
  for (const fn of doc.functions) {
    if (fn.name === name) {
      const params = Array.from({ length: fn.arity }, (_, i) => `x${i + 1}`);
      signatures.push({
        label: `${fn.name}(${params.join(', ')})`,
        documentation: `User-defined function \`${fn.name}/${fn.arity}\`${fn.isPrivate ? ' [private]' : ''}`,
        parameters: params,
      });
    }
  }

  // User-defined macros
  for (const mac of doc.macros) {
    if (mac.name === name) {
      signatures.push({
        label: `${mac.name}(${mac.params.join(', ')})`,
        documentation: `Macro: \`${mac.body}\``,
        parameters: mac.params,
      });
    }
  }

  // User-defined predicates
  for (const pred of doc.predicates) {
    if (pred.name === name) {
      signatures.push({
        label: `${pred.name}(${pred.params.join(', ')})`,
        documentation: `Predicate: \`${pred.body}\``,
        parameters: pred.params,
      });
    }
  }

  if (signatures.length === 0) return undefined;

  return {
    signatures,
    activeSignature: 0,
    activeParameter: Math.min(commaCount, Math.max(0, signatures[0].parameters.length - 1)),
  };
}

export function getDefinitions(doc: ParsedDocument, name: string): SymbolLocation[] {
  const results: SymbolLocation[] = [];

  for (const t of doc.theories) {
    if (t.name === name) results.push({ name, kind: 'theory', range: t.selectionRange });
  }
  for (const fn of doc.functions) {
    if (fn.name === name) results.push({ name, kind: 'function', range: fn.selectionRange });
  }
  for (const mac of doc.macros) {
    if (mac.name === name) results.push({ name, kind: 'macro', range: mac.selectionRange });
  }
  for (const pred of doc.predicates) {
    if (pred.name === name) results.push({ name, kind: 'predicate', range: pred.selectionRange });
  }
  for (const r of doc.rules) {
    if (!r.isAnonymous && r.name === name) results.push({ name, kind: 'rule', range: r.selectionRange });
  }
  for (const l of doc.lemmas) {
    if (l.name === name) results.push({ name, kind: 'lemma', range: l.selectionRange });
  }
  for (const r of doc.restrictions) {
    if (r.name === name) results.push({ name, kind: 'restriction', range: r.selectionRange });
  }
  for (const a of doc.axioms) {
    if (a.name === name) results.push({ name, kind: 'axiom', range: a.selectionRange });
  }
  for (const t of doc.tactics) {
    if (t.name === name) results.push({ name, kind: 'tactic', range: t.selectionRange });
  }

  // If no declaration found, jump to rule sites where this fact is produced (action or conclusion)
  if (results.length === 0) {
    for (const f of doc.facts) {
      if (f.name === name && (f.kind === 'action' || f.kind === 'conclusion')) {
        results.push({ name, kind: 'fact', range: f.nameRange });
      }
    }
    if (results.length === 0) {
      for (const f of doc.facts) {
        if (f.name === name) results.push({ name, kind: 'fact', range: f.nameRange });
      }
    }
  }

  return results;
}

export function getReferences(
  doc: ParsedDocument,
  name: string,
  includeDefinitions = true
): SymbolLocation[] {
  const seen = new Set<string>();
  const results: SymbolLocation[] = [];
  const pushUnique = (loc: SymbolLocation): void => {
    const key = `${loc.range.start.line}:${loc.range.start.character}:${loc.range.end.line}:${loc.range.end.character}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(loc);
  };

  const defKeys = new Set<string>();
  for (const def of getDefinitions(doc, name)) {
    const key = `${def.range.start.line}:${def.range.start.character}:${def.range.end.line}:${def.range.end.character}`;
    if (def.kind !== 'fact') defKeys.add(key);
    if (includeDefinitions) pushUnique(def);
  }

  for (const f of doc.facts) {
    if (f.name === name) {
      const key = `${f.nameRange.start.line}:${f.nameRange.start.character}:${f.nameRange.end.line}:${f.nameRange.end.character}`;
      if (!includeDefinitions && defKeys.has(key)) continue;
      pushUnique({ name, kind: 'fact', range: f.nameRange });
    }
  }

  for (const c of doc.calls) {
    if (c.name === name) {
      const key = `${c.nameRange.start.line}:${c.nameRange.start.character}:${c.nameRange.end.line}:${c.nameRange.end.character}`;
      if (!includeDefinitions && defKeys.has(key)) continue;
      pushUnique({ name, kind: 'call', range: c.nameRange });
    }
  }

  for (const id of doc.identifiers) {
    if (id.name === name) {
      const key = `${id.range.start.line}:${id.range.start.character}:${id.range.end.line}:${id.range.end.character}`;
      if (!includeDefinitions && defKeys.has(key)) continue;
      pushUnique({ name, kind: 'identifier', range: id.range });
    }
  }

  return results;
}

export function getDocumentOutline(doc: ParsedDocument): OutlineNode[] {
  const children: OutlineNode[] = [];

  for (const s of doc.sections) {
    if (s.kind !== 'text') {
      children.push({
        name: s.title,
        detail: s.kind,
        kind: 'section',
        range: s.range,
        selectionRange: s.range,
        children: [],
      });
    }
  }
  for (const fn of doc.functions) {
    children.push({
      name: `${fn.name}/${fn.arity}`,
      detail: fn.modifiers.length ? `[${fn.modifiers.join(', ')}]` : 'function',
      kind: 'function',
      range: fn.range,
      selectionRange: fn.selectionRange,
      children: [],
    });
  }
  for (const eq of doc.equations) {
    children.push({
      name: eq.text.length > 50 ? eq.text.slice(0, 47) + '...' : eq.text,
      detail: 'equation',
      kind: 'equation',
      range: eq.range,
      selectionRange: eq.selectionRange,
      children: [],
    });
  }
  for (const mac of doc.macros) {
    children.push({
      name: `${mac.name}/${mac.arity}`,
      detail: 'macro',
      kind: 'macro',
      range: mac.range,
      selectionRange: mac.selectionRange,
      children: [],
    });
  }
  for (const pred of doc.predicates) {
    children.push({
      name: `${pred.name}/${pred.arity}`,
      detail: 'predicate',
      kind: 'predicate',
      range: pred.range,
      selectionRange: pred.selectionRange,
      children: [],
    });
  }
  for (const r of doc.rules) {
    children.push({
      name: r.name,
      detail: r.attributes.length ? `[${r.attributes.join(', ')}]` : 'rule',
      kind: 'rule',
      range: r.range,
      selectionRange: r.selectionRange,
      children: [],
    });
  }
  for (const r of doc.restrictions) {
    children.push({
      name: r.name,
      detail: 'restriction',
      kind: 'restriction',
      range: r.range,
      selectionRange: r.selectionRange,
      children: [],
    });
  }
  for (const a of doc.axioms) {
    children.push({
      name: a.name,
      detail: 'axiom',
      kind: 'axiom',
      range: a.range,
      selectionRange: a.selectionRange,
      children: [],
    });
  }
  for (const l of doc.lemmas) {
    children.push({
      name: l.name,
      detail: [l.quantifier, ...l.attributes].filter(Boolean).join(', ') || 'lemma',
      kind: 'lemma',
      range: l.range,
      selectionRange: l.selectionRange,
      children: [],
    });
  }
  for (const t of doc.tactics) {
    children.push({
      name: t.name,
      detail: 'tactic',
      kind: 'tactic',
      range: t.range,
      selectionRange: t.selectionRange,
      children: [],
    });
  }

  children.sort((a, b) => a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character);

  if (doc.theories.length === 1) {
    const t = doc.theories[0];
    return [
      {
        name: t.name,
        detail: 'theory',
        kind: 'theory',
        range: t.range,
        selectionRange: t.selectionRange,
        children,
      },
    ];
  }

  if (doc.theories.length > 1) {
    return doc.theories.map((t) => ({
      name: t.name,
      detail: 'theory',
      kind: 'theory',
      range: t.range,
      selectionRange: t.selectionRange,
      children: children.filter(
        (c) =>
          c.range.start.line >= t.range.start.line &&
          (!t.hasEnd || c.range.start.line <= t.range.end.line)
      ),
    }));
  }

  return children;
}

export function getCodeLensItems(doc: ParsedDocument): CodeLensItem[] {
  const lenses: CodeLensItem[] = [];
  for (const t of doc.theories) {
    lenses.push({
      range: t.selectionRange,
      title: 'Check theory',
      command: 'tamarin.checkTheory',
      arguments: [],
    });
  }
  for (const l of doc.lemmas) {
    lenses.push({
      range: l.selectionRange,
      title: `Prove lemma ${l.name}`,
      command: 'tamarin.proveLemma',
      arguments: [l.name],
    });
  }
  return lenses;
}

/**
 * Conservative, syntax-safe formatter for Tamarin files.
 * - Strips trailing horizontal whitespace on every line.
 * - Collapses runs of >2 consecutive blank lines to 2.
 * - Leaves block comments, literate text/section blocks, and string contents untouched.
 * - Ensures a single trailing newline at EOF.
 */
export function formatTamarinDocument(text: string): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const result: string[] = [];

  let blockCommentDepth = 0;
  let inLiterateBlock = false;
  let blankRun = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (blockCommentDepth > 0 || inLiterateBlock) {
      result.push(rawLine.replace(/[ \t]+$/, ''));
      if (inLiterateBlock && rawLine.includes('*}')) {
        inLiterateBlock = false;
      }
      if (blockCommentDepth > 0) {
        blockCommentDepth = updateCommentDepth(rawLine, blockCommentDepth);
      }
      blankRun = 0;
      continue;
    }

    if (trimmed === '') {
      blankRun++;
      if (blankRun <= 2) {
        result.push('');
      }
      continue;
    }
    blankRun = 0;

    result.push(rawLine.replace(/[ \t]+$/, ''));

    if (/\b(?:(?:sub){0,2}section|text)\s*\{\*/.test(rawLine) && !rawLine.includes('*}')) {
      inLiterateBlock = true;
    }
    blockCommentDepth = updateCommentDepth(rawLine, blockCommentDepth);
  }

  while (result.length > 0 && result[result.length - 1] === '') {
    result.pop();
  }

  return result.join(eol) + eol;
}

function updateCommentDepth(line: string, depth: number): number {
  let d = depth;
  for (let i = 0; i < line.length - 1; i++) {
    if (d === 0 && line[i] === '/' && line[i + 1] === '/') {
      break;
    }
    if (line[i] === '/' && line[i + 1] === '*') {
      d++;
      i++;
    } else if (line[i] === '*' && line[i + 1] === '/') {
      d = Math.max(0, d - 1);
      i++;
    }
  }
  return d;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
