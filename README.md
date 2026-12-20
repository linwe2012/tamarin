# Tamarin Prover Language Support for VS Code

Rich, fast language support for [Tamarin Prover](https://tamarin-prover.com/) security protocol models (`.spthy`, `.spl`, `.spthy.tpl`).

All editing, navigation, completion, hover, signature help, folding, outline, and static diagnostics run **purely in TypeScript inside the extension** — they work instantaneously even without `tamarin-prover` installed. When `tamarin-prover` is installed, optional CLI commands let you check theories, prove lemmas, and launch the interactive web UI right from VS Code.

## Features

### Syntax & Editor Ergonomics
- **Upgraded TextMate grammar** (`syntaxes/tamarin.tmLanguage.json`) supporting:
  - `theory` / `begin` / `end`, `builtins`, `functions` (with `[private]`, `[destructor]`), `equations`, `macros`, `predicates`, `heuristic`, `tactic` (`presort`, `prio`, `deprio`, `regex`)
  - Rules with attributes, `let ... in`, `[ premises ] --[ actions ]-> [ conclusions ]`, and `-->`
  - Lemmas, restrictions, axioms (`all-traces`, `exists-trace`, `sources`, `reuse`, `use_induction`, `hide_lemma`, `left`, `right`, `diffEquivLemma`, `equivLemma`)
  - Formula highlighting inside double-quoted strings (`All`, `Ex`, `not`, `==>`, `<=>`, `&`, `|`, `@`, `#i`, `~n`, `$A`, `%x`)
  - Builtin facts (`Fr`, `In`, `Out`, `K`, `KU`, `KD`, `diff`) and builtin theory functions (`h`, `senc`, `sdec`, `aenc`, `adec`, `pk`, `sign`, `verify`, `revealSign`, `revealVerify`, `getMessage`, `pmult`, `em`, `inv`, `XOR`, etc.)
  - Nested block comments (`/* outer /* inner */ outer */`), line comments (`//`), single-quoted public constants (`'const'`)
  - Literate documentation blocks (`section{* ... *}`, `subsection{* ... *}`, `subsubsection{* ... *}`, `text{* ... *}`)
  - Preprocessor directives (`#include`, `#ifdef`, `#ifndef`, `#if`, `#elif`, `#else`, `#endif`, `#define`, `#undef`, `#error`)
- **Language configuration** (`language-configuration.json`): comments, bracket matching, auto-closing/surrounding pairs, indentation rules, and folding markers.
- **Snippets** (`snippets/tamarin.json`): `theory`, `builtins`, `functions`, `funcpriv`, `equations`, `macros`, `predicates`, `rule`, `rulelet`, `init`, `let`, `lemma`, `lemmaex`, `lemmareuse`, `lemmasources`, `lemmaind`, `restriction`, `axiom`, `tactic`, `section`, `text`, `include`, `ifdef`, `f`/`i`/`o`, `pair`, `senc`/`se`, `aenc`, `sign`, `verify`, `cmt`/`cmts`.

### IDE Features (No `tamarin-prover` Binary Required)
- **Document Outline** (`Ctrl+Shift+O` / `Cmd+Shift+O`): hierarchical view of theories, sections, functions, equations, macros, predicates, rules, restrictions, axioms, lemmas, and tactics.
- **Workspace Symbols** (`Ctrl+T` / `Cmd+T`): search symbols across open and workspace `.spthy`, `.spl`, and `.spthy.tpl` files.
- **Go to Definition & Find References**: navigate functions, macros, predicates, rules, lemmas, restrictions, axioms, tactics, and facts/action facts.
- **Clickable `#include` links**: Ctrl/Cmd-click `#include "file.spthy"` to jump straight to the included file.
- **Hover Documentation**: docs for Tamarin keywords, builtins, standard facts, operators, and signatures/bodies for user-defined functions, macros, predicates, rules, lemmas, restrictions, and facts.
- **Context-Aware Completion**: builtin theory names after `builtins:`, lemma attributes inside `lemma name [...]`, keywords, standard facts, builtin functions (filtered by declared `builtins:`), and all symbols indexed from the active file with arity snippets.
- **Signature Help**: parameter hints and active argument tracking for builtin and user-defined functions, macros, and predicates.
- **Folding Ranges**: fold theories, rules, lemmas, restrictions, tactics, block comments, literate `section`/`text` blocks, `#ifdef`..`#endif`, and `//#region`..`//#endregion`.
- **Safe Document Formatting**: strips trailing whitespace, collapses excessive blank lines, ensures a trailing newline, and leaves comments/literate blocks untouched.
- **CodeLens**: inline **Check theory** above `theory` and **Prove lemma** above each `lemma`.
- **Built-in Static Diagnostics**:
  - Unclosed nested `/* ... */` block comments
  - Mismatched or unclosed `()`, `[]`, `{}` delimiters (including inside lemma formulas)
  - Unclosed `theory ... begin` and stray `end`
  - Unknown builtin theory names
  - Duplicate rule, lemma, restriction, axiom, function, macro, predicate, and tactic names
  - Anonymous rules (style warning) and lowercase fact names
  - Missing `in` after `let` inside rules
  - Lemma quantifier typos (e.g., `all-trace` → `all-traces`, `exist-trace` → `exists-trace`)
  - Undefined function/macro calls, arity mismatches, and missing `builtins:` hints (automatically skipped when the file uses `#include`)

### Optional `tamarin-prover` CLI Integration
Commands available via the Command Palette, editor context menu, editor title bar, and CodeLens:
- **Tamarin: Check Theory (Parse & Well-Formedness)** (`tamarin.checkTheory`)
- **Tamarin: Parse Only (--parse-only)** (`tamarin.parseCheck`)
- **Tamarin: Prove Lemma** (`tamarin.proveLemma`)
- **Tamarin: Launch Interactive UI** (`tamarin.interactive`)
- **Tamarin: Show Output** (`tamarin.showOutput`)
- **Tamarin: Clear CLI Diagnostics** (`tamarin.clearDiagnostics`)

CLI stdout/stderr is streamed to the **Tamarin Prover** output channel and parsed into inline diagnostics and lemma verification summaries (`verified` / `falsified` / `analysis incomplete`).

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `tamarin.executablePath` | `"tamarin-prover"` | Path to the `tamarin-prover` executable. |
| `tamarin.autoCheck` | `false` | Automatically run `tamarin-prover` on save (requires binary installed). |
| `tamarin.extraArgs` | `[]` | Extra CLI arguments passed to `tamarin-prover`. |
| `tamarin.diagnostics.enabled` | `true` | Enable built-in static diagnostics. |
| `tamarin.diagnostics.undefinedSymbols` | `true` | Warn on undefined functions/macros (skipped with `#include`). |
| `tamarin.diagnostics.styleWarnings` | `true` | Enable style warnings such as anonymous rules. |
| `tamarin.codeLens.enabled` | `true` | Show CodeLens actions above `theory` and `lemma` declarations. |
| `tamarin.interactive.port` | `3001` | Port for `tamarin-prover interactive`. |
| `tamarin.interactive.extraArgs` | `[]` | Extra CLI arguments for `tamarin-prover interactive`. |

## Development

```bash
npm install
npm run compile
npm test
npx @vscode/vsce package --no-dependencies -o /tmp/tamarin.vsix
```

Marketplace: [leon.tamarin](https://marketplace.visualstudio.com/items?itemName=leon.tamarin)
