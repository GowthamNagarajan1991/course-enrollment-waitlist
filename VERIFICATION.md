# Verification record

Verification was run in this checkout with Node.js 20.17.0 and npm 11.4.2.

| Command | Observed result |
| --- | --- |
| `npm install` | Passed; 281 packages added. npm reported 19 moderate advisories. |
| `npm run check` | Passed; TypeScript compilation succeeded and Jest passed 1 suite / 9 tests. |
| `npm audit --omit=dev` | Passed; 0 production dependency vulnerabilities. |
| `npm audit --json` | Reported 19 moderate vulnerabilities, 0 high, 0 critical, in the development/test dependency tree. |
| `git diff --check` | Passed; no whitespace errors. |

The full dependency tree audit exits nonzero due to the development/test advisories. No production dependency is currently declared. The Jest and ts-jest dependency chain accounts for the development findings; review/update the test toolchain before using it in a security-sensitive environment.
