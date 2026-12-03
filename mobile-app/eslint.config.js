// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // These files predate linting in this app and trip the React Compiler rules (setState in an effect, Date.now()
    // during render, a non-inline useCallback). Rewriting them changes how existing screens load, so they stay
    // warnings here until someone refactors them deliberately. New code (Fan Zone included) gets the full rules.
    files: [
      'app/(tabs)/index.tsx',
      'app/(tabs)/squad.tsx',
      'app/setup.tsx',
      'components/useClientOnlyValue.web.ts',
      'src/lib/api/useApi.ts',
      'src/lib/auth/AuthContext.tsx',
    ],
    rules: {
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/use-memo': 'warn',
    },
  },
]);
