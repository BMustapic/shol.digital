const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// The app's name is the only text that is the same in every language.
const WORDS = '[value=/^(?!\\s*Shol\\.Digital\\s*$)[\\s\\S]*[A-Za-z]/]';
const TEXT = `:matches(Literal${WORDS}, TemplateLiteral:has(TemplateElement[value.raw=/[A-Za-z]{2}/]))`;
const CHOICE = ':matches(ConditionalExpression, LogicalExpression)';
const PROPS = '/^(label|title|message|placeholder|accessibilityLabel|accessibilityHint|aria-label)$/';

/** Text right there, or as one of the answers in `a ? b : c ? d : e` and `a && b`. */
const textIn = (parent) => [
  `${parent} > ${TEXT}`,
  `${parent} > ${CHOICE} > ${TEXT}`,
  `${parent} > ${CHOICE} > ${CHOICE} > ${TEXT}`,
];
const IN_SCREENS = [
  `JSXText${WORDS}`,
  ...textIn(':matches(JSXElement, JSXFragment) > JSXExpressionContainer'),
  `JSXAttribute[name.name=${PROPS}] > ${TEXT}`,
  ...textIn(`JSXAttribute[name.name=${PROPS}] > JSXExpressionContainer`),
  ...textIn(`Property[key.name=${PROPS}]`),
  ...textIn('CallExpression[callee.name=/^(showError|confirmDelete)$/]'),
];

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*', 'release/*'] },
  {
    files: ['src/app/**/*.tsx', 'src/components/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...IN_SCREENS.map((selector) => ({
          selector,
          message: 'Put this text in every file of src/lib/languages.',
        })),
      ],
    },
  },
]);
