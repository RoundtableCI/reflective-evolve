import next from "eslint-config-next/core-web-vitals";

const config = [{ ignores: [".next/**", "next-env.d.ts"] }, ...next,
  // New React Compiler rules in eslint-config-next 16. The code predates them; see CONTRIBUTING.md.
  { rules: { "react-hooks/immutability": "warn", "react-hooks/set-state-in-effect": "warn", "react-hooks/refs": "warn", "react-hooks/purity": "warn" } },
];

export default config;
