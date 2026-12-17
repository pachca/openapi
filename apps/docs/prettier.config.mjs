const config = {
  semi: true,
  singleQuote: true,
  trailingComma: 'es5',
  tabWidth: 2,
  printWidth: 100,
  overrides: [
    {
      // Скиллы приложений агент читает целиком. С proseWrap 'never' prettier пишет широкую таблицу
      // без выравнивания пробелами, а код в них остаётся как в примерах, с которыми его сверяет
      // packages/app-tests/tests/skill.test.ts.
      files: '../../plugins/pachca/skills/pachca-apps*/**/*.md',
      options: { proseWrap: 'never', embeddedLanguageFormatting: 'off' },
    },
  ],
};

export default config;
