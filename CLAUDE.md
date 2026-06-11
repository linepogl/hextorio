# Project Guidelines


## TypeScript

- **Always add access modifiers** to all properties and methods (e.g., `public`, `private`, `protected`). Never rely on implicit defaults.
- **Always add the `override` keyword** to all properties and methods that override members from a parent class. This ensures TypeScript validates the override and prevents accidental signature mismatches.
- **Don't use truthy or falsy checks.** Always use strict equality checks with `===` or `!==`. For example, use `if (value === null)` instead of `if (!value)`.
- **Don't use `||` for default values.** Use the nullish coalescing operator `??` instead. This only provides a default when the value is `null` or `undefined`, not for other falsy values like `0`, `false`, or `""`. For example, use `const count = data.count ?? 0` instead of `const count = data.count || 0`.
- **Never use the `any` type.** Use `unknown` for truly untyped values, or define proper types. Using `any` disables type checking and defeats the purpose of TypeScript.
- **Use ES module `import()` syntax for dynamic imports, never `require()`.**  Dynamic imports should use the `import()` function (ESM syntax) rather than `require()`, even when `esModuleInterop` is enabled. This keeps the codebase consistent with ES module standards and avoids potential issues with bundlers like Vite.

## HTML & CSS

- Never inline styles. Use CSS classes instead.
- If an element is static, it should be created in index.html.

## Workflow

- Don't do any git operation unless explicitly asked
- After each edit, please run the code quality tests and make sure that everything is correct:
  1. `npm run code:fix`
  2. `npm run code:check`
