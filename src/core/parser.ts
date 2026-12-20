export interface Position {
  line: number;
  character: number;
}

export interface Range {
  start: Position;
  end: Position;
}

export interface TheorySymbol {
  name: string;
  range: Range;
  selectionRange: Range;
  beginRange?: Range;
  endRange?: Range;
  hasEnd: boolean;
}

export interface BuiltinDecl {
  name: string;
  range: Range;
}

export interface FunctionSymbol {
  name: string;
  arity: number;
  isPrivate: boolean;
  isDestructor: boolean;
  modifiers: string[];
  range: Range;
  selectionRange: Range;
}

export interface EquationSymbol {
  text: string;
  range: Range;
  selectionRange: Range;
}

export interface MacroSymbol {
  name: string;
  params: string[];
  arity: number;
  body: string;
  range: Range;
  selectionRange: Range;
}

export interface PredicateSymbol {
  name: string;
  params: string[];
  arity: number;
  body: string;
  range: Range;
  selectionRange: Range;
}

export interface FactOccurrence {
  name: string;
  arity: number;
  persistent: boolean;
  kind: 'premise' | 'action' | 'conclusion' | 'formula';
  range: Range;
  nameRange: Range;
  enclosingName?: string;
}

export interface RuleSymbol {
  name: string;
  isAnonymous: boolean;
  attributes: string[];
  letBindings: string[];
  hasUnclosedLet: boolean;
  letRange?: Range;
  premises: FactOccurrence[];
  actions: FactOccurrence[];
  conclusions: FactOccurrence[];
  range: Range;
  selectionRange: Range;
}

export interface LemmaSymbol {
  name: string;
  kind: 'lemma' | 'restriction' | 'axiom';
  attributes: string[];
  quantifier?: string;
  quantifierRange?: Range;
  formula: string;
  formulaRange?: Range;
  range: Range;
  selectionRange: Range;
}

export interface TacticSymbol {
  name: string;
  range: Range;
  selectionRange: Range;
}

export interface SectionSymbol {
  kind: 'section' | 'subsection' | 'subsubsection' | 'text';
  title: string;
  range: Range;
}

export interface IncludeDirective {
  path: string;
  range: Range;
  pathRange: Range;
}

export interface CallOccurrence {
  name: string;
  arity: number;
  range: Range;
  nameRange: Range;
  context: 'term' | 'fact' | 'action' | 'formula' | 'equation' | 'macro' | 'predicate';
  localScope: string[];
  enclosingName?: string;
}

export interface IdentifierOccurrence {
  name: string;
  range: Range;
  context: 'code' | 'formula';
}

export interface FoldingBlock {
  startLine: number;
  endLine: number;
  kind: 'comment' | 'region' | 'declaration';
}

export interface BracketIssue {
  kind: 'mismatch' | 'unclosed' | 'unexpected';
  char: string;
  expected?: string;
  range: Range;
  openRange?: Range;
}

export interface CommentSpan {
  kind: 'line' | 'block';
  range: Range;
  unclosed: boolean;
}

export interface ParsedDocument {
  text: string;
  lineStarts: number[];
  theories: TheorySymbol[];
  builtins: BuiltinDecl[];
  functions: FunctionSymbol[];
  equations: EquationSymbol[];
  macros: MacroSymbol[];
  predicates: PredicateSymbol[];
  rules: RuleSymbol[];
  lemmas: LemmaSymbol[];
  restrictions: LemmaSymbol[];
  axioms: LemmaSymbol[];
  tactics: TacticSymbol[];
  sections: SectionSymbol[];
  includes: IncludeDirective[];
  facts: FactOccurrence[];
  calls: CallOccurrence[];
  identifiers: IdentifierOccurrence[];
  foldingBlocks: FoldingBlock[];
  bracketIssues: BracketIssue[];
  unclosedComments: CommentSpan[];
  strayEnds: Range[];
  hasIncludes: boolean;
  hasPreprocessor: boolean;
}

export type TokenKind =
  | 'word'
  | 'number'
  | 'string'
  | 'sstring'
  | 'punct'
  | 'op'
  | 'preprocessor';

export interface Token {
  kind: TokenKind;
  value: string;
  start: number;
  end: number;
  line: number;
}

const TOP_LEVEL_SECTION_KEYWORDS = new Set([
  'builtins',
  'functions',
  'equations',
  'macros',
  'predicates',
  'rule',
  'lemma',
  'restriction',
  'axiom',
  'tactic',
  'heuristic',
  'options',
  'export',
  'diffEquivLemma',
  'equivLemma',
  'process',
  'section',
  'subsection',
  'subsubsection',
  'text',
  'theory',
  'end',
]);

const NON_CALL_WORDS = new Set([
  'All',
  'Ex',
  'not',
  'if',
  'then',
  'else',
  'let',
  'in',
  'rule',
  'lemma',
  'restriction',
  'axiom',
  'theory',
  'begin',
  'end',
  'functions',
  'equations',
  'macros',
  'predicates',
  'builtins',
  'tactic',
  'heuristic',
  'regex',
  'presort',
  'prio',
  'deprio',
  'new',
  'event',
  'insert',
  'lookup',
  'delete',
  'lock',
  'unlock',
  'phase',
  'process',
  'and',
  'or',
]);

export function computeLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

export function offsetToPosition(lineStarts: number[], offset: number): Position {
  const clamped = Math.max(0, offset);
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= clamped) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const line = Math.max(0, high);
  return { line, character: clamped - lineStarts[line] };
}

export function positionToOffset(lineStarts: number[], pos: Position): number {
  const line = Math.max(0, Math.min(pos.line, lineStarts.length - 1));
  return lineStarts[line] + Math.max(0, pos.character);
}

export function makeRange(lineStarts: number[], start: number, end: number): Range {
  return {
    start: offsetToPosition(lineStarts, start),
    end: offsetToPosition(lineStarts, end),
  };
}

function isIdentStart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
}

function isIdentPart(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    (c >= 48 && c <= 57) ||
    c === 95 ||
    c === 39 // apostrophe in Tamarin identifiers like x'
  );
}

function isDigit(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 48 && c <= 57;
}

function isUpper(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 65 && c <= 90;
}

function isLower(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 97 && c <= 122;
}

function tokenize(
  text: string,
  lineStarts: number[],
  out: {
    tokens: Token[];
    comments: CommentSpan[];
    sections: SectionSymbol[];
    includes: IncludeDirective[];
    foldingBlocks: FoldingBlock[];
    hasPreprocessor: boolean;
  }
): void {
  const len = text.length;
  let i = 0;
  let line = 0;
  let atLineStart = true;

  const regionStack: number[] = [];
  const ifdefStack: number[] = [];

  const advance = (count = 1): void => {
    for (let k = 0; k < count && i < len; k++) {
      if (text[i] === '\n') {
        line++;
        atLineStart = true;
      } else if (text[i] !== ' ' && text[i] !== '\t' && text[i] !== '\r') {
        atLineStart = false;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = text[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance();
      continue;
    }

    // Line comment
    if (ch === '/' && text[i + 1] === '/') {
      const start = i;
      const startLine = line;
      advance(2);
      while (i < len && text[i] !== '\n') {
        advance();
      }
      const commentText = text.slice(start + 2, i).trim();
      out.comments.push({
        kind: 'line',
        range: makeRange(lineStarts, start, i),
        unclosed: false,
      });
      if (/^#?region\b/i.test(commentText)) {
        regionStack.push(startLine);
      } else if (/^#?endregion\b/i.test(commentText)) {
        const openLine = regionStack.pop();
        if (openLine !== undefined && startLine > openLine) {
          out.foldingBlocks.push({ startLine: openLine, endLine: startLine, kind: 'region' });
        }
      }
      continue;
    }

    // Nested block comment /* ... /* ... */ ... */
    if (ch === '/' && text[i + 1] === '*') {
      const start = i;
      const startLine = line;
      let depth = 1;
      advance(2);
      while (i < len && depth > 0) {
        if (text[i] === '/' && text[i + 1] === '*') {
          depth++;
          advance(2);
        } else if (text[i] === '*' && text[i + 1] === '/') {
          depth--;
          advance(2);
        } else {
          advance();
        }
      }
      const unclosed = depth > 0;
      const span: CommentSpan = {
        kind: 'block',
        range: makeRange(lineStarts, start, unclosed ? Math.min(start + 2, len) : i),
        unclosed,
      };
      out.comments.push(span);
      const endLine = offsetToPosition(lineStarts, i).line;
      if (!unclosed && endLine > startLine) {
        out.foldingBlocks.push({ startLine, endLine, kind: 'comment' });
      }
      continue;
    }

    // Preprocessor directive at start of line
    if (atLineStart && ch === '#') {
      const start = i;
      const startLine = line;
      let lineEnd = text.indexOf('\n', i);
      if (lineEnd === -1) lineEnd = len;
      const rawLine = text.slice(i, lineEnd);
      out.hasPreprocessor = true;

      const incMatch = /^#include\s+"([^"]+)"/.exec(rawLine);
      if (incMatch) {
        const pathOffset = rawLine.indexOf('"' + incMatch[1] + '"') + 1;
        out.includes.push({
          path: incMatch[1],
          range: makeRange(lineStarts, start, lineEnd),
          pathRange: makeRange(
            lineStarts,
            start + pathOffset,
            start + pathOffset + incMatch[1].length
          ),
        });
      } else if (/^#(?:ifdef|ifndef|if)\b/.test(rawLine)) {
        ifdefStack.push(startLine);
      } else if (/^#endif\b/.test(rawLine)) {
        const openLine = ifdefStack.pop();
        if (openLine !== undefined && startLine > openLine) {
          out.foldingBlocks.push({ startLine: openLine, endLine: startLine, kind: 'region' });
        }
      }

      out.tokens.push({
        kind: 'preprocessor',
        value: rawLine,
        start,
        end: lineEnd,
        line: startLine,
      });
      advance(lineEnd - i);
      continue;
    }

    // Double-quoted string (formulas, regexes, etc.)
    if (ch === '"') {
      const start = i;
      const startLine = line;
      advance();
      while (i < len && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < len) {
          advance(2);
        } else {
          advance();
        }
      }
      if (i < len && text[i] === '"') {
        advance();
      }
      out.tokens.push({
        kind: 'string',
        value: text.slice(start, i),
        start,
        end: i,
        line: startLine,
      });
      continue;
    }

    // Single-quoted public constant
    if (ch === "'") {
      const start = i;
      const startLine = line;
      advance();
      while (i < len && text[i] !== "'" && text[i] !== '\n') {
        advance();
      }
      if (i < len && text[i] === "'") {
        advance();
      }
      out.tokens.push({
        kind: 'sstring',
        value: text.slice(start, i),
        start,
        end: i,
        line: startLine,
      });
      continue;
    }

    // Identifiers and literate section{* ... *} blocks
    if (isIdentStart(ch)) {
      const start = i;
      const startLine = line;
      advance();
      while (i < len && isIdentPart(text[i])) {
        advance();
      }
      const word = text.slice(start, i);

      // Handle section{* ... *}, subsection{* ... *}, subsubsection{* ... *}, text{* ... *}
      if (
        word === 'section' ||
        word === 'subsection' ||
        word === 'subsubsection' ||
        word === 'text'
      ) {
        let j = i;
        while (j < len && (text[j] === ' ' || text[j] === '\t' || text[j] === '\r' || text[j] === '\n')) {
          j++;
        }
        if (text[j] === '{' && text[j + 1] === '*') {
          advance(j - i + 2);
          const contentStart = i;
          while (i < len && !(text[i] === '*' && text[i + 1] === '}')) {
            advance();
          }
          const contentEnd = i;
          if (i < len) {
            advance(2);
          }
          const endLine = offsetToPosition(lineStarts, i).line;
          const title = text.slice(contentStart, contentEnd).trim().split('\n')[0].trim();
          out.sections.push({
            kind: word,
            title: title || word,
            range: makeRange(lineStarts, start, i),
          });
          if (endLine > startLine) {
            out.foldingBlocks.push({ startLine, endLine, kind: 'comment' });
          }
          continue;
        }
      }

      out.tokens.push({
        kind: 'word',
        value: word,
        start,
        end: i,
        line: startLine,
      });
      continue;
    }

    // Numbers
    if (isDigit(ch)) {
      const start = i;
      const startLine = line;
      while (i < len && isDigit(text[i])) {
        advance();
      }
      out.tokens.push({
        kind: 'number',
        value: text.slice(start, i),
        start,
        end: i,
        line: startLine,
      });
      continue;
    }

    // Multi-char operators
    const three = text.slice(i, i + 3);
    if (three === '--[' || three === ']->' || three === '-->' || three === '<=>' || three === '==>') {
      out.tokens.push({
        kind: 'op',
        value: three,
        start: i,
        end: i + 3,
        line,
      });
      advance(3);
      continue;
    }
    const two = text.slice(i, i + 2);
    if (two === '<-' || two === '->' || two === ':=' || two === '!=' || two === '<=' || two === '>=') {
      out.tokens.push({
        kind: 'op',
        value: two,
        start: i,
        end: i + 2,
        line,
      });
      advance(2);
      continue;
    }

    // Single-char punctuation / operator
    const kind: TokenKind = '()[]{},:;'.includes(ch) ? 'punct' : 'op';
    out.tokens.push({
      kind,
      value: ch,
      start: i,
      end: i + 1,
      line,
    });
    advance();
  }
}

function findMatchingClose(tokens: Token[], openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  const isBracketOpen = openCh === '[' || openCh === '--[';
  const isBracketClose = closeCh === ']' || closeCh === ']->';
  for (let i = openIdx; i < tokens.length; i++) {
    const v = tokens[i].value;
    if (v === openCh || (isBracketOpen && (v === '[' || v === '--['))) {
      depth++;
    } else if (v === closeCh || (isBracketClose && (v === ']' || v === ']->'))) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function countArgsInTokens(tokens: Token[], openParenIdx: number, closeParenIdx: number): number {
  if (closeParenIdx <= openParenIdx + 1) return 0;
  let count = 1;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let angleDepth = 0;
  for (let i = openParenIdx + 1; i < closeParenIdx; i++) {
    const v = tokens[i].value;
    if (v === '(') parenDepth++;
    else if (v === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (v === '[' || v === '--[') bracketDepth++;
    else if (v === ']' || v === ']->') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (v === '{') braceDepth++;
    else if (v === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (v === '<') angleDepth++;
    else if (v === '>') angleDepth = Math.max(0, angleDepth - 1);
    else if (v === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0 && angleDepth === 0) {
      count++;
    }
  }
  return count;
}

function countArgsInString(raw: string, openIdx: number, closeIdx: number): number {
  const inner = raw.slice(openIdx + 1, closeIdx).trim();
  if (!inner) return 0;
  let count = 1;
  let paren = 0;
  let angle = 0;
  let bracket = 0;
  for (let i = openIdx + 1; i < closeIdx; i++) {
    const ch = raw[i];
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    else if (ch === '<') angle++;
    else if (ch === '>') angle = Math.max(0, angle - 1);
    else if (ch === ',' && paren === 0 && bracket === 0 && angle === 0) {
      count++;
    }
  }
  return count;
}

function checkTokenBrackets(tokens: Token[], lineStarts: number[], issues: BracketIssue[]): void {
  const stack: Array<{ char: string; token: Token }> = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closeToOpen: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

  for (const tok of tokens) {
    if (tok.value === '(' || tok.value === '[' || tok.value === '{') {
      stack.push({ char: tok.value, token: tok });
    } else if (tok.value === '--[') {
      stack.push({ char: '[', token: tok });
    } else if (tok.value === ')' || tok.value === ']' || tok.value === '}' || tok.value === ']->') {
      const normalized = tok.value === ']->' ? ']' : tok.value;
      const expectedOpen = closeToOpen[normalized];
      const range = makeRange(lineStarts, tok.start, tok.end);
      if (stack.length === 0) {
        issues.push({ kind: 'unexpected', char: normalized, range });
        continue;
      }
      const top = stack[stack.length - 1];
      if (top.char === expectedOpen) {
        stack.pop();
      } else {
        issues.push({
          kind: 'mismatch',
          char: normalized,
          expected: pairs[top.char],
          range,
          openRange: makeRange(lineStarts, top.token.start, top.token.end),
        });
        stack.pop();
      }
    }
  }

  for (const unclosed of stack) {
    issues.push({
      kind: 'unclosed',
      char: unclosed.char,
      expected: pairs[unclosed.char],
      range: makeRange(lineStarts, unclosed.token.start, unclosed.token.end),
    });
  }
}

function scanFormulaContent(
  text: string,
  lineStarts: number[],
  formulaToken: Token,
  out: {
    facts: FactOccurrence[];
    calls: CallOccurrence[];
    identifiers: IdentifierOccurrence[];
    bracketIssues: BracketIssue[];
  },
  localScope: string[],
  enclosingName?: string
): void {
  // formulaToken.value includes surrounding quotes
  const raw = formulaToken.value;
  if (raw.length < 2) return;
  const contentStart = formulaToken.start + 1;
  const content = raw.slice(1, raw.length - 1);

  // Collect quantifier-bound variables so `All x. ...` doesn't look like a call
  const boundVars = new Set<string>(localScope);
  const quantRe = /\b(?:All|Ex)\s+([^.]+)\./g;
  let qm: RegExpExecArray | null;
  while ((qm = quantRe.exec(content)) !== null) {
    const vars = qm[1].match(/[A-Za-z_][A-Za-z0-9_']*/g);
    if (vars) {
      for (const v of vars) boundVars.add(v);
    }
  }

  // Strip comments and single-quoted strings inside formula while preserving offsets
  const chars = content.split('');
  let k = 0;
  while (k < chars.length) {
    if (chars[k] === '/' && chars[k + 1] === '/') {
      while (k < chars.length && chars[k] !== '\n') {
        chars[k] = ' ';
        k++;
      }
    } else if (chars[k] === '/' && chars[k + 1] === '*') {
      let depth = 1;
      chars[k] = ' ';
      chars[k + 1] = ' ';
      k += 2;
      while (k < chars.length && depth > 0) {
        if (chars[k] === '/' && chars[k + 1] === '*') {
          depth++;
          chars[k] = ' ';
          chars[k + 1] = ' ';
          k += 2;
        } else if (chars[k] === '*' && chars[k + 1] === '/') {
          depth--;
          chars[k] = ' ';
          chars[k + 1] = ' ';
          k += 2;
        } else {
          if (chars[k] !== '\n') chars[k] = ' ';
          k++;
        }
      }
    } else if (chars[k] === "'") {
      chars[k] = ' ';
      k++;
      while (k < chars.length && chars[k] !== "'" && chars[k] !== '\n') {
        chars[k] = ' ';
        k++;
      }
      if (k < chars.length && chars[k] === "'") {
        chars[k] = ' ';
        k++;
      }
    } else {
      k++;
    }
  }
  const cleaned = chars.join('');

  // Check parens/brackets inside formula string
  const stack: Array<{ char: string; offset: number }> = [];
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closeToOpen: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (c === '(' || c === '[' || c === '{') {
      stack.push({ char: c, offset: contentStart + i });
    } else if (c === ')' || c === ']' || c === '}') {
      const range = makeRange(lineStarts, contentStart + i, contentStart + i + 1);
      if (stack.length === 0) {
        out.bracketIssues.push({ kind: 'unexpected', char: c, range });
      } else {
        const top = stack.pop()!;
        if (top.char !== closeToOpen[c]) {
          out.bracketIssues.push({
            kind: 'mismatch',
            char: c,
            expected: pairs[top.char],
            range,
            openRange: makeRange(lineStarts, top.offset, top.offset + 1),
          });
        }
      }
    }
  }
  for (const unclosed of stack) {
    out.bracketIssues.push({
      kind: 'unclosed',
      char: unclosed.char,
      expected: pairs[unclosed.char],
      range: makeRange(lineStarts, unclosed.offset, unclosed.offset + 1),
    });
  }

  // Scan identifiers and calls inside formula
  const idRe = /\b([A-Za-z_][A-Za-z0-9_']*)/g;
  let m: RegExpExecArray | null;
  while ((m = idRe.exec(cleaned)) !== null) {
    const name = m[1];
    const start = m.index;
    const end = start + name.length;
    const prev = start > 0 ? cleaned[start - 1] : '';

    // Skip prefixed variables (#i, ~n, $A, %x)
    if (prev === '#' || prev === '~' || prev === '$' || prev === '%') {
      continue;
    }

    const absStart = contentStart + start;
    const absEnd = contentStart + end;
    out.identifiers.push({
      name,
      range: makeRange(lineStarts, absStart, absEnd),
      context: 'formula',
    });

    // Skip keywords/quantifiers
    if (NON_CALL_WORDS.has(name)) continue;

    // Look ahead for '('
    let p = end;
    while (p < cleaned.length && /\s/.test(cleaned[p])) p++;
    if (cleaned[p] !== '(') continue;

    // Find matching ')'
    let depth = 0;
    let close = -1;
    for (let j = p; j < cleaned.length; j++) {
      if (cleaned[j] === '(') depth++;
      else if (cleaned[j] === ')') {
        depth--;
        if (depth === 0) {
          close = j;
          break;
        }
      }
    }
    if (close === -1) continue;

    const arity = countArgsInString(cleaned, p, close);
    const nameRange = makeRange(lineStarts, absStart, absEnd);
    const callRange = makeRange(lineStarts, absStart, contentStart + close + 1);

    // Check if followed by '@' -> action fact!
    let after = close + 1;
    while (after < cleaned.length && /\s/.test(cleaned[after])) after++;
    const isActionFact = cleaned[after] === '@';

    if (isActionFact || (isUpper(name[0]) && text[absStart - 1] !== '~')) {
      if (isActionFact) {
        out.facts.push({
          name,
          arity,
          persistent: false,
          kind: 'formula',
          range: callRange,
          nameRange,
          enclosingName,
        });
      }
    }

    if (!isActionFact) {
      out.calls.push({
        name,
        arity,
        range: callRange,
        nameRange,
        context: 'formula',
        localScope: Array.from(boundVars),
        enclosingName,
      });
    }
  }
}

function scanFactsInBlock(
  tokens: Token[],
  startIdx: number,
  endIdx: number,
  kind: 'premise' | 'action' | 'conclusion',
  lineStarts: number[],
  out: { facts: FactOccurrence[]; calls: CallOccurrence[] },
  localScope: string[],
  enclosingName?: string
): void {
  // Top-level facts are separated by commas at depth 0
  let i = startIdx;
  while (i < endIdx) {
    // Skip leading commas
    if (tokens[i].value === ',') {
      i++;
      continue;
    }

    let persistent = false;
    let factStart = tokens[i].start;
    if (tokens[i].value === '!') {
      persistent = true;
      i++;
      if (i >= endIdx) break;
    }

    if (tokens[i].kind !== 'word') {
      i++;
      continue;
    }

    const nameTok = tokens[i];
    const nameRange = makeRange(lineStarts, nameTok.start, nameTok.end);
    i++;

    // Optional fact arguments (...)
    if (i < endIdx && tokens[i].value === '(') {
      const closeIdx = findMatchingClose(tokens, i, '(', ')');
      if (closeIdx === -1 || closeIdx >= endIdx) {
        out.facts.push({
          name: nameTok.value,
          arity: 0,
          persistent,
          kind,
          range: makeRange(lineStarts, factStart, nameTok.end),
          nameRange,
          enclosingName,
        });
        break;
      }
      const arity = countArgsInTokens(tokens, i, closeIdx);
      out.facts.push({
        name: nameTok.value,
        arity,
        persistent,
        kind,
        range: makeRange(lineStarts, factStart, tokens[closeIdx].end),
        nameRange,
        enclosingName,
      });

      // Scan nested term calls inside the fact arguments
      scanCallsInRange(
        tokens,
        i + 1,
        closeIdx,
        kind === 'action' ? 'action' : 'term',
        lineStarts,
        out.calls,
        localScope,
        enclosingName
      );

      i = closeIdx + 1;
    } else {
      // Nullary fact like Action or Done
      out.facts.push({
        name: nameTok.value,
        arity: 0,
        persistent,
        kind,
        range: makeRange(lineStarts, factStart, nameTok.end),
        nameRange,
        enclosingName,
      });
    }

    // Skip any trailing tokens (like annotations) until next top-level comma
    let paren = 0;
    let bracket = 0;
    let angle = 0;
    while (i < endIdx) {
      const v = tokens[i].value;
      if (v === '(') paren++;
      else if (v === ')') paren = Math.max(0, paren - 1);
      else if (v === '[') bracket++;
      else if (v === ']') bracket = Math.max(0, bracket - 1);
      else if (v === '<') angle++;
      else if (v === '>') angle = Math.max(0, angle - 1);
      else if (v === ',' && paren === 0 && bracket === 0 && angle === 0) {
        i++;
        break;
      }
      i++;
    }
  }
}

function scanCallsInRange(
  tokens: Token[],
  startIdx: number,
  endIdx: number,
  context: CallOccurrence['context'],
  lineStarts: number[],
  outCalls: CallOccurrence[],
  localScope: string[],
  enclosingName?: string
): void {
  for (let i = startIdx; i < endIdx; i++) {
    const tok = tokens[i];
    if (tok.kind !== 'word') continue;
    if (NON_CALL_WORDS.has(tok.value)) continue;

    // Skip prefixed variables (~x, $A, #i, %n)
    if (i > 0 && (tokens[i - 1].value === '~' || tokens[i - 1].value === '$' || tokens[i - 1].value === '#' || tokens[i - 1].value === '%')) {
      continue;
    }

    if (i + 1 < endIdx && tokens[i + 1].value === '(') {
      const closeIdx = findMatchingClose(tokens, i + 1, '(', ')');
      if (closeIdx !== -1 && closeIdx < endIdx) {
        const arity = countArgsInTokens(tokens, i + 1, closeIdx);
        outCalls.push({
          name: tok.value,
          arity,
          range: makeRange(lineStarts, tok.start, tokens[closeIdx].end),
          nameRange: makeRange(lineStarts, tok.start, tok.end),
          context,
          localScope,
          enclosingName,
        });
      }
    }
  }
}

function isTopLevelStart(tokens: Token[], idx: number): boolean {
  const tok = tokens[idx];
  if (tok.kind !== 'word') return false;
  return TOP_LEVEL_SECTION_KEYWORDS.has(tok.value);
}

function parseAttributes(tokens: Token[], openIdx: number, closeIdx: number): string[] {
  const attrs: string[] = [];
  let buf = '';
  for (let i = openIdx + 1; i < closeIdx; i++) {
    const v = tokens[i].value;
    if (v === ',') {
      if (buf.trim()) attrs.push(buf.trim());
      buf = '';
    } else {
      buf += v;
    }
  }
  if (buf.trim()) attrs.push(buf.trim());
  return attrs;
}

export function isLowercaseFactName(name: string): boolean {
  return name.length > 0 && isLower(name[0]);
}

export function parseTamarinDocument(text: string): ParsedDocument {
  const lineStarts = computeLineStarts(text);
  const tokens: Token[] = [];
  const comments: CommentSpan[] = [];
  const sections: SectionSymbol[] = [];
  const includes: IncludeDirective[] = [];
  const foldingBlocks: FoldingBlock[] = [];
  const lexState = {
    tokens,
    comments,
    sections,
    includes,
    foldingBlocks,
    hasPreprocessor: false,
  };

  tokenize(text, lineStarts, lexState);

  const theories: TheorySymbol[] = [];
  const builtins: BuiltinDecl[] = [];
  const functions: FunctionSymbol[] = [];
  const equations: EquationSymbol[] = [];
  const macros: MacroSymbol[] = [];
  const predicates: PredicateSymbol[] = [];
  const rules: RuleSymbol[] = [];
  const lemmas: LemmaSymbol[] = [];
  const restrictions: LemmaSymbol[] = [];
  const axioms: LemmaSymbol[] = [];
  const tactics: TacticSymbol[] = [];
  const facts: FactOccurrence[] = [];
  const calls: CallOccurrence[] = [];
  const identifiers: IdentifierOccurrence[] = [];
  const bracketIssues: BracketIssue[] = [];
  const strayEnds: Range[] = [];

  checkTokenBrackets(tokens, lineStarts, bracketIssues);

  for (const tok of tokens) {
    if (tok.kind === 'word') {
      identifiers.push({
        name: tok.value,
        range: makeRange(lineStarts, tok.start, tok.end),
        context: 'code',
      });
    }
  }

  let activeTheory: TheorySymbol | undefined;
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind !== 'word') {
      i++;
      continue;
    }

    // theory <Name> begin ... end
    if (tok.value === 'theory') {
      const nameTok = tokens[i + 1];
      if (nameTok && nameTok.kind === 'word') {
        const theory: TheorySymbol = {
          name: nameTok.value,
          range: makeRange(lineStarts, tok.start, nameTok.end),
          selectionRange: makeRange(lineStarts, nameTok.start, nameTok.end),
          hasEnd: false,
        };
        if (tokens[i + 2]?.value === 'begin') {
          theory.beginRange = makeRange(lineStarts, tokens[i + 2].start, tokens[i + 2].end);
          i += 3;
        } else {
          i += 2;
        }
        theories.push(theory);
        activeTheory = theory;
        continue;
      }
      i++;
      continue;
    }

    if (tok.value === 'end') {
      const endRange = makeRange(lineStarts, tok.start, tok.end);
      if (activeTheory && !activeTheory.hasEnd) {
        activeTheory.hasEnd = true;
        activeTheory.endRange = endRange;
        activeTheory.range = { start: activeTheory.range.start, end: endRange.end };
        if (endRange.end.line > activeTheory.range.start.line) {
          foldingBlocks.push({
            startLine: activeTheory.range.start.line,
            endLine: endRange.end.line,
            kind: 'declaration',
          });
        }
        activeTheory = undefined;
      } else {
        strayEnds.push(endRange);
      }
      i++;
      continue;
    }

    // builtins: ...
    if (tok.value === 'builtins' && tokens[i + 1]?.value === ':') {
      let j = i + 2;
      while (j < tokens.length && !isTopLevelStart(tokens, j)) {
        if (tokens[j].kind === 'word') {
          // Join hyphenated builtin names like `symmetric-encryption`
          let name = tokens[j].value;
          const start = tokens[j].start;
          let end = tokens[j].end;
          while (
            j + 2 < tokens.length &&
            tokens[j + 1].value === '-' &&
            tokens[j + 1].start === end &&
            tokens[j + 2].kind === 'word' &&
            tokens[j + 2].start === tokens[j + 1].end
          ) {
            name += '-' + tokens[j + 2].value;
            end = tokens[j + 2].end;
            j += 2;
          }
          builtins.push({ name, range: makeRange(lineStarts, start, end) });
        }
        j++;
      }
      i = j;
      continue;
    }

    // functions: f/1, g/2 [private], ...
    if (tok.value === 'functions' && tokens[i + 1]?.value === ':') {
      let j = i + 2;
      while (j < tokens.length && !isTopLevelStart(tokens, j)) {
        const fnTok = tokens[j];
        if (fnTok.kind === 'word' && tokens[j + 1]?.value === '/' && tokens[j + 2]?.kind === 'number') {
          const arity = parseInt(tokens[j + 2].value, 10);
          let endOffset = tokens[j + 2].end;
          j += 3;
          let modifiers: string[] = [];
          if (tokens[j]?.value === '[') {
            const closeIdx = findMatchingClose(tokens, j, '[', ']');
            if (closeIdx !== -1) {
              modifiers = parseAttributes(tokens, j, closeIdx);
              endOffset = tokens[closeIdx].end;
              j = closeIdx + 1;
            }
          }
          functions.push({
            name: fnTok.value,
            arity,
            isPrivate: modifiers.includes('private'),
            isDestructor: modifiers.includes('destructor'),
            modifiers,
            range: makeRange(lineStarts, fnTok.start, endOffset),
            selectionRange: makeRange(lineStarts, fnTok.start, fnTok.end),
          });
          continue;
        }
        j++;
      }
      i = j;
      continue;
    }

    // equations: lhs = rhs, ...
    if (tok.value === 'equations' && tokens[i + 1]?.value === ':') {
      let j = i + 2;
      let blockStart = j;
      const pushEquation = (s: number, e: number): void => {
        if (e <= s) return;
        const rawStart = tokens[s].start;
        const rawEnd = tokens[e - 1].end;
        const eqText = text.slice(rawStart, rawEnd).trim();
        if (!eqText) return;
        equations.push({
          text: eqText,
          range: makeRange(lineStarts, rawStart, rawEnd),
          selectionRange: makeRange(lineStarts, rawStart, Math.min(rawEnd, rawStart + 40)),
        });
        scanCallsInRange(tokens, s, e, 'equation', lineStarts, calls, []);
      };
      let paren = 0;
      let bracket = 0;
      let angle = 0;
      while (j < tokens.length && !(paren === 0 && bracket === 0 && isTopLevelStart(tokens, j))) {
        const v = tokens[j].value;
        if (v === '(') paren++;
        else if (v === ')') paren = Math.max(0, paren - 1);
        else if (v === '[') bracket++;
        else if (v === ']') bracket = Math.max(0, bracket - 1);
        else if (v === '<') angle++;
        else if (v === '>') angle = Math.max(0, angle - 1);
        else if (v === ',' && paren === 0 && bracket === 0 && angle === 0) {
          pushEquation(blockStart, j);
          blockStart = j + 1;
        }
        j++;
      }
      pushEquation(blockStart, j);
      i = j;
      continue;
    }

    // macros: M(x, y) = body, ...
    if (tok.value === 'macros' && tokens[i + 1]?.value === ':') {
      let j = i + 2;
      while (j < tokens.length && !isTopLevelStart(tokens, j)) {
        if (tokens[j].kind === 'word' && tokens[j + 1]?.value === '(') {
          const nameTok = tokens[j];
          const closeParen = findMatchingClose(tokens, j + 1, '(', ')');
          if (closeParen !== -1 && tokens[closeParen + 1]?.value === '=') {
            const params: string[] = [];
            for (let p = j + 2; p < closeParen; p++) {
              if (tokens[p].kind === 'word') params.push(tokens[p].value);
            }
            const bodyStart = closeParen + 2;
            let k = bodyStart;
            let paren = 0;
            let bracket = 0;
            let angle = 0;
            while (k < tokens.length) {
              const v = tokens[k].value;
              if (paren === 0 && bracket === 0 && angle === 0 && (v === ',' || isTopLevelStart(tokens, k))) {
                break;
              }
              if (v === '(') paren++;
              else if (v === ')') paren = Math.max(0, paren - 1);
              else if (v === '[') bracket++;
              else if (v === ']') bracket = Math.max(0, bracket - 1);
              else if (v === '<') angle++;
              else if (v === '>') angle = Math.max(0, angle - 1);
              k++;
            }
            const endOffset = k > bodyStart ? tokens[k - 1].end : tokens[closeParen + 1].end;
            const body = k > bodyStart ? text.slice(tokens[bodyStart].start, endOffset).trim() : '';
            macros.push({
              name: nameTok.value,
              params,
              arity: params.length,
              body,
              range: makeRange(lineStarts, nameTok.start, endOffset),
              selectionRange: makeRange(lineStarts, nameTok.start, nameTok.end),
            });
            scanCallsInRange(tokens, bodyStart, k, 'macro', lineStarts, calls, params, nameTok.value);
            j = tokens[k]?.value === ',' ? k + 1 : k;
            continue;
          }
        }
        j++;
      }
      i = j;
      continue;
    }

    // predicates: P(x, y) <=> "formula" or P(x, y) <=> expr
    if (tok.value === 'predicates' && tokens[i + 1]?.value === ':') {
      let j = i + 2;
      while (j < tokens.length && !isTopLevelStart(tokens, j)) {
        if (tokens[j].kind === 'word' && tokens[j + 1]?.value === '(') {
          const nameTok = tokens[j];
          const closeParen = findMatchingClose(tokens, j + 1, '(', ')');
          if (closeParen !== -1 && (tokens[closeParen + 1]?.value === '<=>' || tokens[closeParen + 1]?.value === '=')) {
            const params: string[] = [];
            for (let p = j + 2; p < closeParen; p++) {
              if (tokens[p].kind === 'word') params.push(tokens[p].value);
            }
            const bodyStart = closeParen + 2;
            let k = bodyStart;
            while (k < tokens.length && tokens[k].value !== ',' && !isTopLevelStart(tokens, k)) {
              k++;
            }
            const endOffset = k > bodyStart ? tokens[k - 1].end : tokens[closeParen + 1].end;
            const body = k > bodyStart ? text.slice(tokens[bodyStart].start, endOffset).trim() : '';
            predicates.push({
              name: nameTok.value,
              params,
              arity: params.length,
              body,
              range: makeRange(lineStarts, nameTok.start, endOffset),
              selectionRange: makeRange(lineStarts, nameTok.start, nameTok.end),
            });
            // If predicate body is quoted or inline tokens, scan accordingly
            for (let t = bodyStart; t < k; t++) {
              if (tokens[t].kind === 'string') {
                scanFormulaContent(text, lineStarts, tokens[t], { facts, calls, identifiers, bracketIssues }, params, nameTok.value);
              }
            }
            if (bodyStart < k && tokens[bodyStart].kind !== 'string') {
              scanCallsInRange(tokens, bodyStart, k, 'predicate', lineStarts, calls, params, nameTok.value);
            }
            j = tokens[k]?.value === ',' ? k + 1 : k;
            continue;
          }
        }
        j++;
      }
      i = j;
      continue;
    }

    // rule [Name] [attrs]: [let ... in] [premises] --[actions]-> [conclusions]
    if (tok.value === 'rule') {
      let j = i + 1;
      let name = '<anonymous>';
      let isAnonymous = true;
      let selectionRange = makeRange(lineStarts, tok.start, tok.end);
      let attributes: string[] = [];

      if (tokens[j]?.kind === 'word') {
        name = tokens[j].value;
        isAnonymous = false;
        selectionRange = makeRange(lineStarts, tokens[j].start, tokens[j].end);
        j++;
      }
      if (tokens[j]?.value === '[') {
        const closeAttr = findMatchingClose(tokens, j, '[', ']');
        if (closeAttr !== -1) {
          attributes = parseAttributes(tokens, j, closeAttr);
          j = closeAttr + 1;
        }
      }
      if (tokens[j]?.value === ':') {
        j++;
      }

      const letBindings: string[] = [];
      let hasUnclosedLet = false;
      let letRange: Range | undefined;
      if (tokens[j]?.value === 'let') {
        const letTok = tokens[j];
        let inIdx = -1;
        for (let k = j + 1; k < tokens.length; k++) {
          if (tokens[k].value === 'in') {
            inIdx = k;
            break;
          }
          if (tokens[k].value === '--[' || tokens[k].value === '-->' || isTopLevelStart(tokens, k)) {
            break;
          }
        }
        if (inIdx === -1) {
          hasUnclosedLet = true;
          letRange = makeRange(lineStarts, letTok.start, letTok.end);
        } else {
          // Extract LHS variable names in `let a = ..., b = ... in`
          for (let k = j + 1; k < inIdx; k++) {
            if (tokens[k].kind === 'word' && tokens[k + 1]?.value === '=') {
              letBindings.push(tokens[k].value);
            }
          }
          scanCallsInRange(tokens, j + 1, inIdx, 'term', lineStarts, calls, letBindings, name);
          j = inIdx + 1;
        }
      }

      const premises: FactOccurrence[] = [];
      const actions: FactOccurrence[] = [];
      const conclusions: FactOccurrence[] = [];
      let ruleEnd = j > i ? tokens[j - 1].end : tok.end;

      // Premises [...]
      if (tokens[j]?.value === '[') {
        const closePrem = findMatchingClose(tokens, j, '[', ']');
        if (closePrem !== -1) {
          const premOut = { facts: premises, calls };
          scanFactsInBlock(tokens, j + 1, closePrem, 'premise', lineStarts, premOut, letBindings, name);
          ruleEnd = tokens[closePrem].end;
          j = closePrem + 1;
        }
      }

      // Transition --[actions]-> or -->
      if (tokens[j]?.value === '--[') {
        const closeAct = findMatchingClose(tokens, j, '--[', ']');
        if (closeAct !== -1) {
          const actOut = { facts: actions, calls };
          scanFactsInBlock(tokens, j + 1, closeAct, 'action', lineStarts, actOut, letBindings, name);
          ruleEnd = tokens[closeAct].end;
          j = closeAct + 1;
        }
      } else if (tokens[j]?.value === '-->') {
        ruleEnd = tokens[j].end;
        j++;
      }

      // Conclusions [...]
      if (tokens[j]?.value === '[') {
        const closeConc = findMatchingClose(tokens, j, '[', ']');
        if (closeConc !== -1) {
          const concOut = { facts: conclusions, calls };
          scanFactsInBlock(tokens, j + 1, closeConc, 'conclusion', lineStarts, concOut, letBindings, name);
          ruleEnd = tokens[closeConc].end;
          j = closeConc + 1;
        }
      }

      facts.push(...premises, ...actions, ...conclusions);
      const startLine = offsetToPosition(lineStarts, tok.start).line;
      const endLine = offsetToPosition(lineStarts, ruleEnd).line;
      if (endLine > startLine) {
        foldingBlocks.push({ startLine, endLine, kind: 'declaration' });
      }
      rules.push({
        name,
        isAnonymous,
        attributes,
        letBindings,
        hasUnclosedLet,
        letRange,
        premises,
        actions,
        conclusions,
        range: makeRange(lineStarts, tok.start, ruleEnd),
        selectionRange,
      });
      i = Math.max(j, i + 1);
      continue;
    }

    // lemma / restriction / axiom
    if (tok.value === 'lemma' || tok.value === 'restriction' || tok.value === 'axiom') {
      const declKind = tok.value;
      let j = i + 1;
      let name = '<anonymous>';
      let selectionRange = makeRange(lineStarts, tok.start, tok.end);
      let attributes: string[] = [];
      let quantifier: string | undefined;
      let quantifierRange: Range | undefined;
      let formula = '';
      let formulaRange: Range | undefined;
      let endOffset = tok.end;

      if (tokens[j]?.kind === 'word') {
        name = tokens[j].value;
        selectionRange = makeRange(lineStarts, tokens[j].start, tokens[j].end);
        endOffset = tokens[j].end;
        j++;
      }
      if (tokens[j]?.value === '[') {
        const closeAttr = findMatchingClose(tokens, j, '[', ']');
        if (closeAttr !== -1) {
          attributes = parseAttributes(tokens, j, closeAttr);
          endOffset = tokens[closeAttr].end;
          j = closeAttr + 1;
        }
      }
      if (tokens[j]?.value === ':') {
        endOffset = tokens[j].end;
        j++;
      }
      // Quantifier (e.g. all-traces, exists-trace, or typo like all-trace)
      if (tokens[j]?.kind === 'word' && tokens[j].value !== 'lemma') {
        let qName = tokens[j].value;
        const qStart = tokens[j].start;
        let qEnd = tokens[j].end;
        while (
          j + 2 < tokens.length &&
          tokens[j + 1].value === '-' &&
          tokens[j + 1].start === qEnd &&
          tokens[j + 2].kind === 'word' &&
          tokens[j + 2].start === tokens[j + 1].end
        ) {
          qName += '-' + tokens[j + 2].value;
          qEnd = tokens[j + 2].end;
          j += 2;
        }
        quantifier = qName;
        quantifierRange = makeRange(lineStarts, qStart, qEnd);
        endOffset = qEnd;
        j++;
      }
      if (tokens[j]?.kind === 'string') {
        const strTok = tokens[j];
        formula = strTok.value.slice(1, Math.max(1, strTok.value.length - 1));
        formulaRange = makeRange(lineStarts, strTok.start, strTok.end);
        endOffset = strTok.end;
        scanFormulaContent(text, lineStarts, strTok, { facts, calls, identifiers, bracketIssues }, [], name);
        j++;
      }

      const startLine = offsetToPosition(lineStarts, tok.start).line;
      const endLine = offsetToPosition(lineStarts, endOffset).line;
      if (endLine > startLine) {
        foldingBlocks.push({ startLine, endLine, kind: 'declaration' });
      }
      const sym: LemmaSymbol = {
        name,
        kind: declKind,
        attributes,
        quantifier,
        quantifierRange,
        formula,
        formulaRange,
        range: makeRange(lineStarts, tok.start, endOffset),
        selectionRange,
      };
      if (declKind === 'lemma') lemmas.push(sym);
      else if (declKind === 'restriction') restrictions.push(sym);
      else axioms.push(sym);

      i = Math.max(j, i + 1);
      continue;
    }

    // tactic: Name
    if (tok.value === 'tactic' && tokens[i + 1]?.value === ':') {
      const nameTok = tokens[i + 2];
      const name = nameTok?.kind === 'word' ? nameTok.value : '<anonymous>';
      const selRange = nameTok
        ? makeRange(lineStarts, nameTok.start, nameTok.end)
        : makeRange(lineStarts, tok.start, tok.end);
      let j = nameTok ? i + 3 : i + 2;
      while (j < tokens.length && !isTopLevelStart(tokens, j)) {
        j++;
      }
      const endOffset = j > i ? tokens[j - 1].end : tok.end;
      const startLine = offsetToPosition(lineStarts, tok.start).line;
      const endLine = offsetToPosition(lineStarts, endOffset).line;
      if (endLine > startLine) {
        foldingBlocks.push({ startLine, endLine, kind: 'declaration' });
      }
      tactics.push({
        name,
        range: makeRange(lineStarts, tok.start, endOffset),
        selectionRange: selRange,
      });
      i = j;
      continue;
    }

    i++;
  }

  return {
    text,
    lineStarts,
    theories,
    builtins,
    functions,
    equations,
    macros,
    predicates,
    rules,
    lemmas,
    restrictions,
    axioms,
    tactics,
    sections,
    includes,
    facts,
    calls,
    identifiers,
    foldingBlocks,
    bracketIssues,
    unclosedComments: comments.filter((c) => c.unclosed),
    strayEnds,
    hasIncludes: includes.length > 0,
    hasPreprocessor: lexState.hasPreprocessor,
  };
}
