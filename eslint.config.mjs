import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

// eslint-config-next 16 ships flat configs directly, so FlatCompat is neither
// needed nor compatible here.
const eslintConfig = [
  ...coreWebVitals,
  ...typescript,
  {
    rules: {
      // `{ node, ...props }` is how react-markdown components drop the AST node.
      "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true, argsIgnorePattern: "^_" }],
    },
  },
  { ignores: [".next/**", "node_modules/**", ".data/**", "next-env.d.ts", "deploy-pkg/**"] },
];

export default eslintConfig;
