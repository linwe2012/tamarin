export interface FunctionSpec {
  name: string;
  arity: number;
  params: string[];
  builtin?: string;
  signature: string;
  description: string;
  equations?: string[];
  isFact?: boolean;
}

export interface BuiltinSpec {
  name: string;
  description: string;
  functions: FunctionSpec[];
  equations: string[];
}

export interface DocEntry {
  name: string;
  kind: 'keyword' | 'operator' | 'attribute' | 'fact' | 'builtin';
  detail: string;
  description: string;
}

export const BUILTIN_THEORIES: BuiltinSpec[] = [
  {
    name: 'hashing',
    description: 'Cryptographic one-way hash function `h/1`.',
    functions: [
      {
        name: 'h',
        arity: 1,
        params: ['m'],
        builtin: 'hashing',
        signature: 'h(m)',
        description: 'Cryptographic one-way hash function (no equations).',
      },
    ],
    equations: [],
  },
  {
    name: 'symmetric-encryption',
    description: 'Symmetric authenticated encryption with `senc/2` and `sdec/2`.',
    functions: [
      {
        name: 'senc',
        arity: 2,
        params: ['m', 'k'],
        builtin: 'symmetric-encryption',
        signature: 'senc(m, k)',
        description: 'Encrypt message `m` symmetrically with key `k`.',
        equations: ['sdec(senc(m, k), k) = m'],
      },
      {
        name: 'sdec',
        arity: 2,
        params: ['c', 'k'],
        builtin: 'symmetric-encryption',
        signature: 'sdec(c, k)',
        description: 'Decrypt symmetric ciphertext `c` with key `k`.',
        equations: ['sdec(senc(m, k), k) = m'],
      },
    ],
    equations: ['sdec(senc(m, k), k) = m'],
  },
  {
    name: 'asymmetric-encryption',
    description: 'Public-key encryption with `aenc/2`, `adec/2`, and `pk/1`.',
    functions: [
      {
        name: 'aenc',
        arity: 2,
        params: ['m', 'pk'],
        builtin: 'asymmetric-encryption',
        signature: 'aenc(m, pk)',
        description: 'Encrypt message `m` asymmetrically under public key `pk`.',
        equations: ['adec(aenc(m, pk(sk)), sk) = m'],
      },
      {
        name: 'adec',
        arity: 2,
        params: ['c', 'sk'],
        builtin: 'asymmetric-encryption',
        signature: 'adec(c, sk)',
        description: 'Decrypt asymmetric ciphertext `c` with secret key `sk`.',
        equations: ['adec(aenc(m, pk(sk)), sk) = m'],
      },
      {
        name: 'pk',
        arity: 1,
        params: ['sk'],
        builtin: 'asymmetric-encryption',
        signature: 'pk(sk)',
        description: 'Derive the public key corresponding to secret key `sk`.',
      },
    ],
    equations: ['adec(aenc(m, pk(sk)), sk) = m'],
  },
  {
    name: 'signing',
    description: 'Digital signatures with `sign/2`, `verify/3`, `pk/1`, and `true/0`.',
    functions: [
      {
        name: 'sign',
        arity: 2,
        params: ['m', 'sk'],
        builtin: 'signing',
        signature: 'sign(m, sk)',
        description: 'Sign message `m` using secret key `sk`.',
        equations: ['verify(sign(m, sk), m, pk(sk)) = true'],
      },
      {
        name: 'verify',
        arity: 3,
        params: ['sig', 'm', 'pk'],
        builtin: 'signing',
        signature: 'verify(sig, m, pk)',
        description: 'Verify signature `sig` on message `m` under public key `pk`. Evaluates to `true` when valid.',
        equations: ['verify(sign(m, sk), m, pk(sk)) = true'],
      },
      {
        name: 'pk',
        arity: 1,
        params: ['sk'],
        builtin: 'signing',
        signature: 'pk(sk)',
        description: 'Derive the public verification key from signing key `sk`.',
      },
      {
        name: 'true',
        arity: 0,
        params: [],
        builtin: 'signing',
        signature: 'true',
        description: 'Constant representing a successful signature verification.',
      },
    ],
    equations: ['verify(sign(m, sk), m, pk(sk)) = true'],
  },
  {
    name: 'revealing-signing',
    description: 'Message-revealing signatures with `revealSign/2`, `revealVerify/3`, `getMessage/1`, `pk/1`, and `true/0`.',
    functions: [
      {
        name: 'revealSign',
        arity: 2,
        params: ['m', 'sk'],
        builtin: 'revealing-signing',
        signature: 'revealSign(m, sk)',
        description: 'Create a signature on `m` with `sk` from which `m` can be recovered.',
        equations: [
          'getMessage(revealSign(m, sk)) = m',
          'revealVerify(revealSign(m, sk), m, pk(sk)) = true',
        ],
      },
      {
        name: 'revealVerify',
        arity: 3,
        params: ['sig', 'm', 'pk'],
        builtin: 'revealing-signing',
        signature: 'revealVerify(sig, m, pk)',
        description: 'Verify a message-revealing signature.',
        equations: ['revealVerify(revealSign(m, sk), m, pk(sk)) = true'],
      },
      {
        name: 'getMessage',
        arity: 1,
        params: ['sig'],
        builtin: 'revealing-signing',
        signature: 'getMessage(sig)',
        description: 'Recover the signed message from a revealing signature.',
        equations: ['getMessage(revealSign(m, sk)) = m'],
      },
      {
        name: 'pk',
        arity: 1,
        params: ['sk'],
        builtin: 'revealing-signing',
        signature: 'pk(sk)',
        description: 'Derive public verification key from secret key `sk`.',
      },
      {
        name: 'true',
        arity: 0,
        params: [],
        builtin: 'revealing-signing',
        signature: 'true',
        description: 'Constant representing a successful signature verification.',
      },
    ],
    equations: [
      'getMessage(revealSign(m, sk)) = m',
      'revealVerify(revealSign(m, sk), m, pk(sk)) = true',
    ],
  },
  {
    name: 'diffie-hellman',
    description: 'Diffie-Hellman exponentiation (`^`, `*`, `inv/1`, `one/0`).',
    functions: [
      {
        name: 'inv',
        arity: 1,
        params: ['x'],
        builtin: 'diffie-hellman',
        signature: 'inv(x)',
        description: 'Multiplicative inverse of exponent `x` in the DH exponent group.',
        equations: ['x * inv(x) = one'],
      },
      {
        name: 'one',
        arity: 0,
        params: [],
        builtin: 'diffie-hellman',
        signature: 'one',
        description: 'Identity element of the DH exponent group.',
      },
      {
        name: 'exp',
        arity: 2,
        params: ['g', 'x'],
        builtin: 'diffie-hellman',
        signature: 'g^x',
        description: 'Diffie-Hellman exponentiation (infix syntax `g^x`).',
      },
      {
        name: 'mult',
        arity: 2,
        params: ['x', 'y'],
        builtin: 'diffie-hellman',
        signature: 'x * y',
        description: 'Associative-commutative exponent multiplication (infix syntax `x * y`).',
      },
    ],
    equations: [
      '(x^y)^z = x^(y*z)',
      'x^one = x',
      'x * one = x',
      'x * inv(x) = one',
      'inv(inv(x)) = x',
    ],
  },
  {
    name: 'bilinear-pairing',
    description: 'Bilinear pairing operations `pmult/2` and `em/2` (extends Diffie-Hellman).',
    functions: [
      {
        name: 'pmult',
        arity: 2,
        params: ['x', 'P'],
        builtin: 'bilinear-pairing',
        signature: 'pmult(x, P)',
        description: 'Scalar multiplication of elliptic curve point `P` by scalar `x`.',
      },
      {
        name: 'em',
        arity: 2,
        params: ['P', 'Q'],
        builtin: 'bilinear-pairing',
        signature: 'em(P, Q)',
        description: 'Symmetric bilinear pairing map on group elements `P` and `Q`.',
        equations: ['em(pmult(x, P), Q) = em(P, Q)^x'],
      },
    ],
    equations: [
      'pmult(x, pmult(y, P)) = pmult(x*y, P)',
      'pmult(one, P) = P',
      'em(P, Q) = em(Q, P)',
      'em(pmult(x, P), Q) = em(P, Q)^x',
    ],
  },
  {
    name: 'xor',
    description: 'Exclusive OR (`XOR` / `⊕`) with neutral element `zero/0`.',
    functions: [
      {
        name: 'zero',
        arity: 0,
        params: [],
        builtin: 'xor',
        signature: 'zero',
        description: 'Identity element for exclusive OR.',
      },
      {
        name: 'XOR',
        arity: 2,
        params: ['x', 'y'],
        builtin: 'xor',
        signature: 'x XOR y',
        description: 'Associative-commutative exclusive OR (infix `XOR` or `⊕`).',
      },
    ],
    equations: ['x ⊕ x = zero', 'x ⊕ zero = x', 'x ⊕ y = y ⊕ x'],
  },
  {
    name: 'multiset',
    description: 'Associative-commutative multiset union operator (`+`).',
    functions: [],
    equations: ['(x + y) + z = x + (y + z)', 'x + y = y + x'],
  },
  {
    name: 'locations-report',
    description: 'Location reporting primitives `report/2`, `check_rep/2`, and `get_rep/1`.',
    functions: [
      {
        name: 'report',
        arity: 2,
        params: ['m', 'loc'],
        builtin: 'locations-report',
        signature: 'report(m, loc)',
        description: 'Attach location attestation `loc` to message `m`.',
      },
      {
        name: 'check_rep',
        arity: 2,
        params: ['r', 'loc'],
        builtin: 'locations-report',
        signature: 'check_rep(r, loc)',
        description: 'Check that report `r` originates from location `loc`.',
      },
      {
        name: 'get_rep',
        arity: 1,
        params: ['r'],
        builtin: 'locations-report',
        signature: 'get_rep(r)',
        description: 'Extract the message from a report term.',
      },
    ],
    equations: ['check_rep(report(m, loc), loc) = m', 'get_rep(report(m, loc)) = m'],
  },
  {
    name: 'reliable-channel',
    description: 'Reliable channel built-in facts for SAPIC+ / Tamarin models.',
    functions: [],
    equations: [],
  },
  {
    name: 'natural-numbers',
    description: 'Natural number sort `%x`, successor `+`, `1`, and comparison `<` in formulas.',
    functions: [],
    equations: [],
  },
  {
    name: 'destructor-equations',
    description: 'Support for destructor annotations `[destructor]` on user-defined functions.',
    functions: [],
    equations: [],
  },
];

export const BUILTIN_BY_NAME = new Map<string, BuiltinSpec>(
  BUILTIN_THEORIES.map((b) => [b.name, b])
);

/** Always-available builtin functions (pair/fst/snd/diff). */
export const CORE_FUNCTIONS: FunctionSpec[] = [
  {
    name: 'pair',
    arity: 2,
    params: ['x', 'y'],
    signature: 'pair(x, y)',
    description: 'Construct a pair of messages. Syntactic sugar: `<x, y>`.',
    equations: ['fst(pair(x, y)) = x', 'snd(pair(x, y)) = y'],
  },
  {
    name: 'fst',
    arity: 1,
    params: ['p'],
    signature: 'fst(p)',
    description: 'Extract the first component of a pair.',
    equations: ['fst(<x, y>) = x'],
  },
  {
    name: 'snd',
    arity: 1,
    params: ['p'],
    signature: 'snd(p)',
    description: 'Extract the second component of a pair.',
    equations: ['snd(<x, y>) = y'],
  },
  {
    name: 'diff',
    arity: 2,
    params: ['left', 'right'],
    signature: 'diff(left, right)',
    description: 'Observational equivalence operator comparing `left` and `right` bi-systems (used with `--diff`).',
  },
];

/** Built-in facts always recognized by Tamarin. */
export const STANDARD_FACTS: FunctionSpec[] = [
  {
    name: 'Fr',
    arity: 1,
    params: ['~n'],
    signature: 'Fr(~n)',
    description: 'Built-in fact generating a globally unique fresh nonce `~n`. May only appear in rule premises.',
    isFact: true,
  },
  {
    name: 'In',
    arity: 1,
    params: ['m'],
    signature: 'In(m)',
    description: 'Built-in fact receiving message `m` from the untrusted Dolev-Yao network (adversary knowledge).',
    isFact: true,
  },
  {
    name: 'Out',
    arity: 1,
    params: ['m'],
    signature: 'Out(m)',
    description: 'Built-in fact sending message `m` to the untrusted Dolev-Yao network (adds `m` to adversary knowledge).',
    isFact: true,
  },
  {
    name: 'K',
    arity: 1,
    params: ['m'],
    signature: 'K(m)',
    description: 'Built-in action fact representing that the adversary knows message `m` at a given timepoint.',
    isFact: true,
  },
  {
    name: 'KU',
    arity: 1,
    params: ['m'],
    signature: 'KU(m)',
    description: 'Built-in action fact indicating the adversary constructs (up) message `m` (often used in `[sources]` lemmas).',
    isFact: true,
  },
  {
    name: 'KD',
    arity: 1,
    params: ['m'],
    signature: 'KD(m)',
    description: 'Built-in fact indicating the adversary deconstructs (down) message `m`.',
    isFact: true,
  },
  {
    name: 'IsNat',
    arity: 1,
    params: ['n'],
    signature: 'IsNat(n)',
    description: 'Built-in fact asserting `n` is a natural number (requires `natural-numbers`).',
    isFact: true,
  },
];

export const BUILTIN_FUNCTIONS_MAP = new Map<string, FunctionSpec[]>();
for (const fn of [...CORE_FUNCTIONS, ...STANDARD_FACTS]) {
  const list = BUILTIN_FUNCTIONS_MAP.get(fn.name) ?? [];
  list.push(fn);
  BUILTIN_FUNCTIONS_MAP.set(fn.name, list);
}
for (const b of BUILTIN_THEORIES) {
  for (const fn of b.functions) {
    const list = BUILTIN_FUNCTIONS_MAP.get(fn.name) ?? [];
    list.push(fn);
    BUILTIN_FUNCTIONS_MAP.set(fn.name, list);
  }
}

export const KEYWORD_DOCS: Record<string, DocEntry> = {
  theory: {
    name: 'theory',
    kind: 'keyword',
    detail: 'theory <Name> begin ... end',
    description: 'Declares a Tamarin security protocol theory containing equational theory definitions, rules, restrictions, and lemmas.',
  },
  begin: {
    name: 'begin',
    kind: 'keyword',
    detail: 'theory <Name> begin',
    description: 'Begins the body of a Tamarin theory.',
  },
  end: {
    name: 'end',
    kind: 'keyword',
    detail: 'end',
    description: 'Ends the body of a Tamarin theory.',
  },
  builtins: {
    name: 'builtins',
    kind: 'keyword',
    detail: 'builtins: <theory>, ...',
    description: 'Imports built-in equational theories such as `hashing`, `symmetric-encryption`, `asymmetric-encryption`, `signing`, `diffie-hellman`, `xor`, or `multiset`.',
  },
  functions: {
    name: 'functions',
    kind: 'keyword',
    detail: 'functions: f/arity [private], ...',
    description: 'Declares user-defined function symbols with their arity. Add `[private]` to prevent the adversary from applying the function.',
  },
  equations: {
    name: 'equations',
    kind: 'keyword',
    detail: 'equations: lhs = rhs, ...',
    description: 'Defines custom convergent equational theory rewrite rules over declared function symbols.',
  },
  macros: {
    name: 'macros',
    kind: 'keyword',
    detail: 'macros: M(x, y) = term, ...',
    description: 'Defines reusable term-level macros expanded during parsing.',
  },
  predicates: {
    name: 'predicates',
    kind: 'keyword',
    detail: 'predicates: P(x, y) <=> formula',
    description: 'Defines reusable formula-level predicates for lemmas and restrictions.',
  },
  rule: {
    name: 'rule',
    kind: 'keyword',
    detail: 'rule <Name> [attrs]: [ premises ] --[ actions ]-> [ conclusions ]',
    description: 'Defines a labeled multiset rewriting rule modeling protocol behavior or attacker capabilities.',
  },
  let: {
    name: 'let',
    kind: 'keyword',
    detail: 'let x = term in ...',
    description: 'Introduces local variable bindings scoped to the enclosing rule.',
  },
  in: {
    name: 'in',
    kind: 'keyword',
    detail: 'let ... in [ premises ]',
    description: 'Ends a `let` binding block inside a rule.',
  },
  lemma: {
    name: 'lemma',
    kind: 'keyword',
    detail: 'lemma <Name> [attrs]: (all-traces | exists-trace) "formula"',
    description: 'Declares a security property to be verified over traces of the protocol.',
  },
  restriction: {
    name: 'restriction',
    kind: 'keyword',
    detail: 'restriction <Name>: "formula"',
    description: 'Constrains the set of valid traces explored during verification (replaces legacy `axiom`).',
  },
  axiom: {
    name: 'axiom',
    kind: 'keyword',
    detail: 'axiom <Name>: "formula"',
    description: 'Legacy alias for `restriction`. Constrains the explored trace set.',
  },
  tactic: {
    name: 'tactic',
    kind: 'keyword',
    detail: 'tactic: <Name>',
    description: 'Defines a built-in proof goal ranking strategy (replaces external oracle scripts).',
  },
  presort: {
    name: 'presort',
    kind: 'keyword',
    detail: 'presort: S | s | C | c | I | i | O | o',
    description: 'Sets the base heuristic sorting method used by a `tactic`.',
  },
  prio: {
    name: 'prio',
    kind: 'keyword',
    detail: 'prio: { ... } / regex "..."',
    description: 'Prioritizes matching proof goals inside a `tactic`.',
  },
  deprio: {
    name: 'deprio',
    kind: 'keyword',
    detail: 'deprio: { ... } / regex "..."',
    description: 'Deprioritizes matching proof goals inside a `tactic`.',
  },
  heuristic: {
    name: 'heuristic',
    kind: 'keyword',
    detail: 'heuristic: <S|s|C|c|I|i|O|o|{tactic}>',
    description: 'Configures the default proof search heuristic for the theory or lemma.',
  },
  section: {
    name: 'section',
    kind: 'keyword',
    detail: 'section{* Title *}',
    description: 'Starts a literate section heading in the theory.',
  },
  subsection: {
    name: 'subsection',
    kind: 'keyword',
    detail: 'subsection{* Title *}',
    description: 'Starts a literate subsection heading in the theory.',
  },
  text: {
    name: 'text',
    kind: 'keyword',
    detail: 'text{* ... *}',
    description: 'Embeds literate documentation text in the theory.',
  },
  'all-traces': {
    name: 'all-traces',
    kind: 'attribute',
    detail: 'lemma quantifier',
    description: 'Asserts the lemma formula holds on **every** valid trace of the protocol (default).',
  },
  'exists-trace': {
    name: 'exists-trace',
    kind: 'attribute',
    detail: 'lemma quantifier',
    description: 'Asserts there exists **at least one** valid trace satisfying the lemma formula (used for executability checks).',
  },
  sources: {
    name: 'sources',
    kind: 'attribute',
    detail: 'lemma attribute [sources]',
    description: 'Marks a lemma used to resolve partial deconstructions during precomputation.',
  },
  reuse: {
    name: 'reuse',
    kind: 'attribute',
    detail: 'lemma attribute [reuse]',
    description: 'Allows verified lemmas marked `[reuse]` to be assumed while proving subsequent lemmas.',
  },
  use_induction: {
    name: 'use_induction',
    kind: 'attribute',
    detail: 'lemma attribute [use_induction]',
    description: 'Enables induction over trace length when proving the lemma.',
  },
  hide_lemma: {
    name: 'hide_lemma',
    kind: 'attribute',
    detail: 'lemma attribute [hide_lemma=name]',
    description: 'Excludes the specified `[reuse]` lemma when proving this lemma.',
  },
  'auto-sources': {
    name: 'auto-sources',
    kind: 'keyword',
    detail: '--auto-sources',
    description: 'Automatically generates source lemmas for partial deconstructions.',
  },
  private: {
    name: 'private',
    kind: 'attribute',
    detail: 'function modifier [private]',
    description: 'Marks a function symbol as private so the Dolev-Yao adversary cannot construct applications of it.',
  },
  destructor: {
    name: 'destructor',
    kind: 'attribute',
    detail: 'function modifier [destructor]',
    description: 'Marks a function symbol as a destructor (requires `builtins: destructor-equations`).',
  },
  All: {
    name: 'All',
    kind: 'operator',
    detail: 'universal quantifier',
    description: 'Universal quantification over message variables or temporal variables (`#i`). Example: `All x #i. A(x) @ i ==> ...`',
  },
  Ex: {
    name: 'Ex',
    kind: 'operator',
    detail: 'existential quantifier',
    description: 'Existential quantification over message variables or temporal variables (`#i`). Example: `Ex #j. B() @ j & j < i`',
  },
  not: {
    name: 'not',
    kind: 'operator',
    detail: 'logical negation',
    description: 'Logical negation in guarded first-order formulas.',
  },
  T: {
    name: 'T',
    kind: 'operator',
    detail: 'logical true',
    description: 'Boolean truth constant in trace formulas.',
  },
  F: {
    name: 'F',
    kind: 'operator',
    detail: 'logical false',
    description: 'Boolean falsity constant in trace formulas.',
  },
  left: {
    name: 'left',
    kind: 'attribute',
    detail: 'diff lemma attribute [left]',
    description: 'Restricts a lemma to the left system in `--diff` mode.',
  },
  right: {
    name: 'right',
    kind: 'attribute',
    detail: 'diff lemma attribute [right]',
    description: 'Restricts a lemma to the right system in `--diff` mode.',
  },
  diffEquivLemma: {
    name: 'diffEquivLemma',
    kind: 'keyword',
    detail: 'diffEquivLemma',
    description: 'Requests observational equivalence checking in `--diff` mode.',
  },
  equivLemma: {
    name: 'equivLemma',
    kind: 'keyword',
    detail: 'equivLemma',
    description: 'Declares an equivalence lemma between two processes.',
  },
};

export const LEMMA_ATTRIBUTES = [
  'sources',
  'reuse',
  'use_induction',
  'hide_lemma=',
  'heuristic=',
  'left',
  'right',
  'output=',
  'no_precomp',
];

export const ALL_KEYWORDS = Object.keys(KEYWORD_DOCS).concat([
  'subsubsection',
  'modulo',
  'default_rules',
  'options',
  'export',
  'regex',
  'color',
  'colour',
  'role',
  'no_derivcheck',
  'no_precomp',
  'process',
  'new',
  'event',
  'insert',
  'lookup',
  'delete',
  'lock',
  'unlock',
  'phase',
  'if',
  'then',
  'else',
]);
