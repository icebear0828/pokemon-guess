import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      'data/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.{ts,mts}', 'packages/shared/**/*.{ts,mts}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  // Strict Hexagonal DDD Boundary: Backend Domain Layer (100% pure TypeScript)
  {
    files: ['apps/api/src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'hono', message: 'Domain layer must not depend on Hono HTTP framework.' },
            { name: 'drizzle-orm', message: 'Domain layer must not depend on Drizzle ORM.' },
            { name: 'better-sqlite3', message: 'Domain layer must not depend on SQLite driver.' },
            { name: 'sharp', message: 'Domain layer must not depend on Sharp imaging adapter.' },
            { name: 'dotenv', message: 'Domain layer must not read process env via dotenv.' },
            { name: 'node:fs', message: 'Domain layer must not perform direct filesystem I/O.' },
            { name: 'node:fs/promises', message: 'Domain layer must not perform direct filesystem I/O.' },
            { name: 'fs', message: 'Domain layer must not perform direct filesystem I/O.' },
            { name: 'fs/promises', message: 'Domain layer must not perform direct filesystem I/O.' },
            { name: 'node:http', message: 'Domain layer must not depend on Node HTTP.' },
            { name: 'node:https', message: 'Domain layer must not depend on Node HTTPS.' },
            { name: 'http', message: 'Domain layer must not depend on Node HTTP.' },
            { name: 'https', message: 'Domain layer must not depend on Node HTTPS.' },
          ],
          patterns: [
            {
              regex: '^(hono|@hono|drizzle-orm)/',
              message: 'Domain layer must not depend on web/ORM frameworks.',
            },
            {
              regex: '^(\\.\\./)+(infrastructure|interfaces|application|composition)(/|$)',
              message:
                'Domain layer must not import from outer DDD layers (application, infrastructure, interfaces, composition).',
            },
          ],
        },
      ],
    },
  },
  // Strict Hexagonal DDD Boundary: Backend Application Layer (Use Cases depend only on Domain + shared)
  {
    files: ['apps/api/src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'hono', message: 'Application layer must not depend on Hono HTTP framework.' },
            { name: 'drizzle-orm', message: 'Application layer must not depend on Drizzle ORM.' },
            { name: 'better-sqlite3', message: 'Application layer must not depend on SQLite driver.' },
            { name: 'sharp', message: 'Application layer must not depend on Sharp imaging adapter.' },
            { name: 'dotenv', message: 'Application layer must not load env via dotenv.' },
            { name: 'node:fs', message: 'Application layer must use storage ports instead of node:fs.' },
            { name: 'node:fs/promises', message: 'Application layer must use storage ports instead of node:fs/promises.' },
            { name: 'fs', message: 'Application layer must use storage ports instead of fs.' },
            { name: 'fs/promises', message: 'Application layer must use storage ports instead of fs/promises.' },
          ],
          patterns: [
            {
              regex: '^(hono|@hono|drizzle-orm)/',
              message: 'Application layer must not depend on web/ORM frameworks.',
            },
            {
              regex: '^(\\.\\./)+(infrastructure|interfaces|composition)(/|$)',
              message:
                'Application layer must not import from outer DDD layers (infrastructure, interfaces, composition).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  // Strict Frontend DDD Boundary: Domain Model Layer (pure TypeScript, framework-free)
  {
    files: ['apps/web/src/domains/*/model/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Frontend domain models must remain pure TypeScript without React.' },
            { name: 'react-dom', message: 'Frontend domain models must remain pure TypeScript without React DOM.' },
            { name: '@tanstack/react-query', message: 'Frontend domain models must not depend on TanStack Query.' },
            { name: 'lucide-react', message: 'Frontend domain models must not depend on UI icon libraries.' },
          ],
          patterns: [
            {
              regex: '^(react|react-dom|@tanstack/react-query|lucide-react)/',
              message: 'Frontend domain models must remain pure TypeScript without UI framework imports.',
            },
          ],
        },
      ],
    },
  },
);
