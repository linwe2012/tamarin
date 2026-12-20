import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { parseTamarinDocument } from '../core/parser';
import { analyzeStaticDiagnostics, parseTamarinCliOutput } from '../core/diagnostics';
import {
  formatTamarinDocument,
  getCodeLensItems,
  getCompletions,
  getDefinitions,
  getDocumentOutline,
  getHoverInfo,
  getReferences,
  getSignatureHelp,
} from '../core/features';

const SAMPLE_THEORY = `theory NeedhamSchroeder
begin

builtins: asymmetric-encryption, hashing
functions: tag/1, secret_fn/2 [private]
equations: tag(h(x)) = x
macros: EncMsg(n, id, key) = aenc(<n, id>, key)
predicates: Valid(x) <=> Ex k. x = h(k)

/* Outer comment
   /* Nested comment */
   Still commented: rule Fake: [ ] --> [ ]
*/

section{* Protocol Rules *}

rule Register_pk:
    [ Fr(~ltk) ]
  --[ Register($A, ~ltk) ]->
    [ !Ltk($A, ~ltk), !Pk($A, pk(~ltk)), Out(pk(~ltk)) ]

rule Client_Send [color=#aabbcc]:
  let
    msg = EncMsg(~na, $A, pkB)
  in
    [ Fr(~na), !Pk($B, pkB) ]
  --[ Send($A, $B, ~na), Secret(~na) ]->
    [ Out(msg), ClientState($A, $B, ~na) ]

rule Server_Recv:
    [ In(aenc(<na, idA>, pk(~ltkB))), !Ltk($B, ~ltkB) ]
  -->
    [ Out(h(na)) ]

restriction Equality:
  "All x y #i. Eq(x, y) @ i ==> x = y"

axiom Legacy:
  "All x #i. Register(x, x) @ i ==> T"

lemma executable:
  exists-trace
  "Ex A B n #i. Send(A, B, n) @ i"

lemma secrecy [reuse, use_induction]:
  all-traces
  "All n #i. Secret(n) @ i ==> not (Ex #j. K(n) @ j)"

tactic: ns_tactic
presort: S
prio:
  regex ".*Ltk.*"

end
`;

describe('Tamarin Parser & Indexer', () => {
  it('parses a complete theory with all major constructs', () => {
    const doc = parseTamarinDocument(SAMPLE_THEORY);

    assert.equal(doc.theories.length, 1);
    assert.equal(doc.theories[0].name, 'NeedhamSchroeder');
    assert.equal(doc.theories[0].hasEnd, true);

    assert.deepEqual(
      doc.builtins.map((b) => b.name),
      ['asymmetric-encryption', 'hashing']
    );

    assert.equal(doc.functions.length, 2);
    assert.equal(doc.functions[0].name, 'tag');
    assert.equal(doc.functions[0].arity, 1);
    assert.equal(doc.functions[0].isPrivate, false);
    assert.equal(doc.functions[1].name, 'secret_fn');
    assert.equal(doc.functions[1].arity, 2);
    assert.equal(doc.functions[1].isPrivate, true);

    assert.equal(doc.equations.length, 1);
    assert.equal(doc.macros.length, 1);
    assert.equal(doc.macros[0].name, 'EncMsg');
    assert.deepEqual(doc.macros[0].params, ['n', 'id', 'key']);

    assert.equal(doc.predicates.length, 1);
    assert.equal(doc.predicates[0].name, 'Valid');
    assert.equal(doc.predicates[0].arity, 1);

    // Nested comment must hide `rule Fake`
    assert.deepEqual(
      doc.rules.map((r) => r.name),
      ['Register_pk', 'Client_Send', 'Server_Recv']
    );
    assert.deepEqual(doc.rules[1].attributes, ['color=#aabbcc']);
    assert.deepEqual(doc.rules[1].letBindings, ['msg']);
    assert.equal(doc.rules[1].hasUnclosedLet, false);

    assert.equal(doc.restrictions.length, 1);
    assert.equal(doc.restrictions[0].name, 'Equality');
    assert.equal(doc.axioms.length, 1);
    assert.equal(doc.axioms[0].name, 'Legacy');

    assert.equal(doc.lemmas.length, 2);
    assert.equal(doc.lemmas[0].name, 'executable');
    assert.equal(doc.lemmas[0].quantifier, 'exists-trace');
    assert.equal(doc.lemmas[1].name, 'secrecy');
    assert.equal(doc.lemmas[1].quantifier, 'all-traces');
    assert.deepEqual(doc.lemmas[1].attributes, ['reuse', 'use_induction']);

    assert.equal(doc.tactics.length, 1);
    assert.equal(doc.tactics[0].name, 'ns_tactic');

    assert.equal(doc.sections.length, 1);
    assert.equal(doc.sections[0].title, 'Protocol Rules');

    assert.equal(doc.unclosedComments.length, 0);
    assert.equal(doc.bracketIssues.length, 0);
    assert.equal(doc.strayEnds.length, 0);
  });

  it('tracks #include and #ifdef folding ranges', () => {
    const src = `#include "common.spthy"
#ifdef EXTRA
rule Extra:
  [ Fr(~x) ] --> [ Out(~x) ]
#endif
`;
    const doc = parseTamarinDocument(src);
    assert.equal(doc.hasIncludes, true);
    assert.equal(doc.includes.length, 1);
    assert.equal(doc.includes[0].path, 'common.spthy');
    assert.ok(doc.foldingBlocks.some((b) => b.startLine === 1 && b.endLine === 4 && b.kind === 'region'));
  });

  it('ignores single-quoted public constants and literate text blocks', () => {
    const src = `theory ConstTest
begin
text{* Unmatched ( bracket in prose should not fail *}
rule R:
  [ ] --[ Tag('unmatched (') ]-> [ Out('hello') ]
end
`;
    const doc = parseTamarinDocument(src);
    const diags = analyzeStaticDiagnostics(doc);
    assert.equal(diags.length, 0);
  });

  it('detects nested unclosed block comment', () => {
    const src = `theory C
begin
/* outer /* inner */
end
`;
    const doc = parseTamarinDocument(src);
    assert.equal(doc.unclosedComments.length, 1);
    const diags = analyzeStaticDiagnostics(doc);
    assert.ok(diags.some((d) => d.code === 'unclosed-comment'));
  });
});

describe('Static Diagnostics', () => {
  it('produces zero diagnostics for a valid theory', () => {
    const doc = parseTamarinDocument(SAMPLE_THEORY);
    const diags = analyzeStaticDiagnostics(doc);
    assert.deepEqual(diags, []);
  });

  it('flags mismatched/unclosed delimiters, unclosed theory, and stray end', () => {
    const src = `theory Broken
begin
rule R:
  [ Fr(~x) ] --> [ Out(h(~x) ]
`;
    const doc = parseTamarinDocument(src);
    const diags = analyzeStaticDiagnostics(doc);
    assert.ok(diags.some((d) => d.code === 'unclosed-theory'));
    assert.ok(diags.some((d) => d.code === 'mismatched-delimiter' || d.code === 'unclosed-delimiter'));

    const stray = parseTamarinDocument('end\n');
    const strayDiags = analyzeStaticDiagnostics(stray);
    assert.ok(strayDiags.some((d) => d.code === 'stray-end'));
  });

  it('flags duplicate declarations, anonymous rule, lowercase facts, missing in, and quantifier typo', () => {
    const src = `theory Issues
begin
functions: f/1, f/2
rule Dup: [ ] --> [ ]
rule Dup: [ ] --> [ ]
rule: [ badFact(~x) ] --> [ Out(~x) ]
rule MissingIn:
  let x = ~y
  [ Fr(~y) ] --> [ Out(x) ]
lemma L: all-trace "T"
lemma L: exist-trace "T"
end
`;
    const doc = parseTamarinDocument(src);
    const diags = analyzeStaticDiagnostics(doc);
    const codes = new Set(diags.map((d) => d.code));

    assert.ok(codes.has('duplicate-function'));
    assert.ok(codes.has('duplicate-rule'));
    assert.ok(codes.has('duplicate-lemma'));
    assert.ok(codes.has('anonymous-rule'));
    assert.ok(codes.has('fact-uppercase'));
    assert.ok(codes.has('missing-in'));
    assert.ok(codes.has('lemma-quantifier'));

    const noStyle = analyzeStaticDiagnostics(doc, { styleWarnings: false });
    assert.ok(!noStyle.some((d) => d.code === 'anonymous-rule'));
  });

  it('flags undefined symbols, arity mismatches, and missing builtins (unless #include is present)', () => {
    const src = `theory Calls
begin
functions: foo/2
rule R:
  [ Fr(~k), Fr(~m) ]
  -->
  [ Out(foo(~k)), Out(senc(~m, ~k)), Out(unknownFn(~k)) ]
end
`;
    const doc = parseTamarinDocument(src);
    const diags = analyzeStaticDiagnostics(doc);
    assert.ok(diags.some((d) => d.code === 'arity-mismatch' && d.message.includes('foo')));
    assert.ok(diags.some((d) => d.code === 'missing-builtin' && d.message.includes('symmetric-encryption')));
    assert.ok(diags.some((d) => d.code === 'undefined-symbol' && d.message.includes('unknownFn')));

    const withInclude = parseTamarinDocument('#include "defs.spthy"\n' + src);
    const incDiags = analyzeStaticDiagnostics(withInclude);
    assert.ok(!incDiags.some((d) => d.code === 'undefined-symbol'));
  });

  it('parses tamarin-prover CLI errors, warnings, and lemma results', () => {
    const output = `
"/tmp/test.spthy" (line 14, column 3):
unexpected "foo"
expecting rule, lemma, or end

WARNING: the following wellformedness checks failed!
  secrecy (all-traces): verified (18 steps)
  executable (exists-trace): falsified - found trace (5 steps)
  auth (all-traces): analysis incomplete (25 steps)
`;
    const parsed = parseTamarinCliOutput(output);
    assert.equal(parsed.diagnostics.length, 2);
    assert.equal(parsed.diagnostics[0].range.start.line, 13);
    assert.equal(parsed.diagnostics[0].range.start.character, 2);
    assert.equal(parsed.diagnostics[0].severity, 'error');
    assert.equal(parsed.diagnostics[1].severity, 'warning');
    assert.equal(parsed.lemmaResults.length, 3);
    assert.equal(parsed.lemmaResults[0].status, 'verified');
    assert.equal(parsed.lemmaResults[1].status, 'falsified');
    assert.equal(parsed.lemmaResults[2].status, 'incomplete');
  });
});

describe('IDE Features (Outline, Hover, Completion, Signature, Navigation, Format)', () => {
  const doc = parseTamarinDocument(SAMPLE_THEORY);

  it('builds a hierarchical outline rooted at the theory', () => {
    const outline = getDocumentOutline(doc);
    assert.equal(outline.length, 1);
    assert.equal(outline[0].name, 'NeedhamSchroeder');
    assert.equal(outline[0].kind, 'theory');
    const names = outline[0].children.map((c) => c.name);
    assert.ok(names.includes('tag/1'));
    assert.ok(names.includes('EncMsg/1') === false && names.includes('EncMsg/3'));
    assert.ok(names.includes('Client_Send'));
    assert.ok(names.includes('secrecy'));
    assert.ok(names.includes('Equality'));
    assert.ok(names.includes('ns_tactic'));
  });

  it('provides hover info for user symbols, builtins, facts, and keywords', () => {
    // Line of `builtins: asymmetric-encryption, hashing`
    const bHover = getHoverInfo(doc, { line: 3, character: 15 });
    assert.ok(bHover && bHover.markdown.includes('asymmetric-encryption'));

    // Hover on `EncMsg` usage inside Client_Send
    const lineIdx = SAMPLE_THEORY.split('\n').findIndex((l) => l.includes('msg = EncMsg('));
    const colIdx = SAMPLE_THEORY.split('\n')[lineIdx].indexOf('EncMsg') + 1;
    const mHover = getHoverInfo(doc, { line: lineIdx, character: colIdx });
    assert.ok(mHover && mHover.markdown.includes('aenc(<n, id>, key)'));

    // Hover on `Fr`
    const frLine = SAMPLE_THEORY.split('\n').findIndex((l) => l.includes('Fr(~ltk)'));
    const frCol = SAMPLE_THEORY.split('\n')[frLine].indexOf('Fr') + 1;
    const frHover = getHoverInfo(doc, { line: frLine, character: frCol });
    assert.ok(frHover && frHover.markdown.includes('fresh nonce'));
  });

  it('provides context-aware completions', () => {
    const builtinSrc = 'builtins: ';
    const bDoc = parseTamarinDocument(builtinSrc);
    const bItems = getCompletions(bDoc, { line: 0, character: builtinSrc.length });
    assert.ok(bItems.some((i) => i.label === 'symmetric-encryption'));
    assert.ok(!bItems.some((i) => i.label === 'rule'));

    const attrSrc = 'lemma foo [';
    const aDoc = parseTamarinDocument(attrSrc);
    const aItems = getCompletions(aDoc, { line: 0, character: attrSrc.length });
    assert.ok(aItems.some((i) => i.label === 'use_induction'));
    assert.ok(!aItems.some((i) => i.label === 'rule'));

    const general = getCompletions(doc, { line: 10, character: 0 });
    assert.ok(general.some((i) => i.label === 'EncMsg' && i.isSnippet));
    assert.ok(general.some((i) => i.label === 'secret_fn' && i.isSnippet));
    assert.ok(general.some((i) => i.label === 'Secret'));
  });

  it('provides signature help with active parameter index', () => {
    const src = `builtins: signing\nrule R: [ ] --> [ Out(verify(sig, msg, )) ]`;
    const sDoc = parseTamarinDocument(src);
    const col = src.split('\n')[1].indexOf('))');
    const sig = getSignatureHelp(sDoc, { line: 1, character: col });
    assert.ok(sig);
    assert.equal(sig.signatures[0].label, 'verify(sig, m, pk)');
    assert.equal(sig.activeParameter, 2);

    // User-defined macro signature help
    const macroSrc = SAMPLE_THEORY + '\n// call EncMsg(a, b';
    const mDoc = parseTamarinDocument(macroSrc);
    const lastLine = macroSrc.split('\n').length - 1;
    const mSig = getSignatureHelp(mDoc, { line: lastLine, character: macroSrc.split('\n')[lastLine].length });
    assert.ok(mSig);
    assert.equal(mSig.signatures[0].label, 'EncMsg(n, id, key)');
    assert.equal(mSig.activeParameter, 1);
  });

  it('resolves go-to-definition and references', () => {
    const fnDefs = getDefinitions(doc, 'EncMsg');
    assert.equal(fnDefs.length, 1);
    assert.equal(fnDefs[0].kind, 'macro');

    const secretDefs = getDefinitions(doc, 'Secret');
    assert.equal(secretDefs.length, 1);
    assert.equal(secretDefs[0].kind, 'fact');

    const secretRefs = getReferences(doc, 'Secret');
    assert.ok(secretRefs.length >= 2);
  });

  it('emits CodeLens items for theories and lemmas', () => {
    const lenses = getCodeLensItems(doc);
    assert.equal(lenses.length, 3);
    assert.equal(lenses[0].command, 'tamarin.checkTheory');
    assert.equal(lenses[1].command, 'tamarin.proveLemma');
    assert.deepEqual(lenses[1].arguments, ['executable']);
    assert.deepEqual(lenses[2].arguments, ['secrecy']);
  });

  it('formats safely without touching block comments or literate blocks', () => {
    const raw = `theory T   \nbegin\n\n\n\n/* keep   \n   /* nested */  \n*/  \ntext{* prose   \nline2   *}\nend   `;
    const formatted = formatTamarinDocument(raw);
    assert.ok(formatted.endsWith('\n'));
    assert.ok(!formatted.endsWith('\n\n'));
    assert.ok(!formatted.includes('\n\n\n\n'));
    assert.ok(formatted.includes('theory T\n'));
    assert.ok(formatted.includes('/* nested */'));
    assert.ok(formatted.includes('text{* prose\nline2   *}'));
  });
});

describe('Extension Manifest & Grammar JSON Integrity', () => {
  const root = path.resolve(__dirname, '../..');
  for (const rel of [
    'package.json',
    'language-configuration.json',
    'syntaxes/tamarin.tmLanguage.json',
    'snippets/tamarin.json',
  ]) {
    it(`${rel} is valid JSON`, () => {
      const full = path.join(root, rel);
      const raw = fs.readFileSync(full, 'utf8');
      assert.doesNotThrow(() => JSON.parse(raw));
    });
  }

  it('all regex patterns in tamarin.tmLanguage.json compile cleanly', () => {
    const grammar = JSON.parse(
      fs.readFileSync(path.join(root, 'syntaxes/tamarin.tmLanguage.json'), 'utf8')
    ) as unknown;
    let count = 0;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      for (const [k, v] of Object.entries(node)) {
        if ((k === 'match' || k === 'begin' || k === 'end') && typeof v === 'string') {
          assert.doesNotThrow(() => new RegExp(v), `Invalid regex for ${k}: ${v}`);
          count++;
        } else if (typeof v === 'object') {
          walk(v);
        }
      }
    };
    walk(grammar);
    assert.ok(count > 20);
  });
});
