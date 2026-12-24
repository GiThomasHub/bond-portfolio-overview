// Ohne Abhängigkeiten: Die Regeln stehen hier ausgeschrieben, installiert wird nur ESLint selbst (.pre-commit-config.yaml).
const browser = ['document', 'window', 'location', 'history', 'sessionStorage', 'Node', 'Option', 'FormData', 'requestAnimationFrame', 'matchMedia'];
const both = ['atob', 'btoa', 'console', 'fetch', 'setTimeout', 'clearTimeout', 'AbortSignal', 'TextDecoder', 'TextEncoder', 'URL', 'URLSearchParams', 'Response'];
const node = ['process', 'Buffer', 'setImmediate'];
const globals = (names) => Object.fromEntries(names.map((name) => [name, 'readonly']));

const rules = {
  'array-callback-return': 'error',
  'constructor-super': 'error',
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'getter-return': 'error',
  'no-async-promise-executor': 'error',
  'no-class-assign': 'error',
  'no-cond-assign': 'error',
  'no-const-assign': 'error',
  'no-constant-condition': 'error',
  'no-control-regex': 'error',
  'no-debugger': 'error',
  'no-dupe-args': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-duplicate-imports': 'error',
  'no-empty': 'error',
  'no-eval': 'error',
  'no-fallthrough': 'error',
  'no-func-assign': 'error',
  'no-implied-eval': 'error',
  'no-import-assign': 'error',
  'no-new-func': 'error',
  'no-promise-executor-return': 'error',
  'no-redeclare': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-shadow': 'error',
  'no-sparse-arrays': 'error',
  'no-this-before-super': 'error',
  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  'no-use-before-define': ['error', { functions: false, variables: false }],
  'no-useless-catch': 'error',
  'no-useless-escape': 'error',
  'no-var': 'error',
  'prefer-const': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
};

const say = (message) => ({ message });
const HTML = say('Kein HTML aus Zeichenketten. Elemente mit h() aus ui.js bauen.');
const STORAGE = say('Alle GitHub-Pages-Seiten des Kontos teilen sich diesen Speicher. sessionStorage verwenden.');

export default [
  { linterOptions: { reportUnusedDisableDirectives: 'error' }, languageOptions: { ecmaVersion: 2025, sourceType: 'module' }, rules },
  {
    files: ['src/**/*.js'],
    languageOptions: { globals: globals([...browser, ...both]) },
    rules: {
      'no-console': 'error',
      'no-restricted-globals': ['error', { name: 'localStorage', ...STORAGE }, { name: 'indexedDB', ...STORAGE }],
      'no-restricted-properties': ['error',
        ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'srcdoc', 'setHTMLUnsafe'].map((property) => ({ property, ...HTML })),
        { object: 'document', property: 'write', ...HTML },
        { property: 'localStorage', ...STORAGE }],
    },
  },
  { files: ['**/*.mjs'], languageOptions: { globals: globals([...node, ...both]) } },
];
