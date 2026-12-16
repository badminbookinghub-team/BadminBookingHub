// ESLint flat config for the whole monorepo (PA1 §3.2: ESLint; NFR-14: lint on every PR).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

/** Packages that only the outer ring (adapters, composition root, server) may import (PA3 §3.1 Dependency Rule). */
const infrastructurePackages = ['express', 'pg', 'bcrypt', 'bcryptjs', 'supertest'];

export default tseslint.config(
  {
    // src/web/public/assets: the design-taste-frontend kit, copied as it is (spec 20).
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'docs/**',
      'pa/**',
      'src/web/public/assets/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'xxx'], location: 'anywhere' }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: globals.node,
    },
  },
  {
    // k6 scripts (module 18) run in the k6 runtime, which provides these globals.
    files: ['load/**/*.js'],
    languageOptions: {
      globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly', open: 'readonly' },
    },
  },
  {
    files: ['src/api/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Dependency Rule: the domain ring imports nothing from outer rings or infrastructure.
    files: ['src/api/src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: infrastructurePackages,
          patterns: ['**/application/**', '**/ports/**', '**/adapters/**', '**/composition-root*'],
        },
      ],
    },
  },
  {
    // Application and ports depend only on domain and ports (PA3 §3.1, ADR-002).
    files: ['src/api/src/application/**/*.ts', 'src/api/src/ports/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: infrastructurePackages, patterns: ['**/adapters/**', '**/composition-root*'] },
      ],
    },
  },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  prettier,
);
