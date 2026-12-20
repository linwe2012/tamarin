# Changelog

## 1.0.0
- Upgraded extension toolchain to TypeScript with strict type checking and Node unit tests (`npm test`).
- Expanded language registration to `.spthy`, `.spl`, and `.spthy.tpl`.
- Replaced legacy YAML/XML grammar with a modern `syntaxes/tamarin.tmLanguage.json` supporting nested block comments, literate `section`/`text` blocks, preprocessor directives, formula highlighting, tactics, builtins, and typed variables.
- Added complete `language-configuration.json` and expanded `snippets/tamarin.json`.
- Added pure TypeScript parser/indexer and IDE features (Document/Workspace Symbols, Go to Definition, Find References, Hover, context-aware Completion, Signature Help, Folding, Safe Formatting, clickable `#include` links, CodeLens).
- Added built-in static diagnostics (nested unclosed comments, mismatched delimiters, unclosed theories, duplicates, lowercase facts, anonymous rules, missing `let..in`, quantifier typos, arity mismatches, missing `builtins:` hints, undefined symbols).
- Added optional `tamarin-prover` CLI integration (check theory, parse-only, prove lemma, interactive UI, output parsing into inline diagnostics).

## 0.0.9
- Initial syntax highlighting and snippet collection.
