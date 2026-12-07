import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'public/**/*', 'node_modules/**/*', 'src/**/*', '*.ts', '*.tsx', '*.mjs', '*.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
