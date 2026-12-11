# Implementation Plan: Personal Expense Budget Tracker

## Overview

Build a zero-dependency, mobile-first expense tracking web app that runs by opening `index.html` directly in a browser. The implementation is split into incremental steps: project scaffold → data layer → business logic → UI rendering → chart → theme → wiring and integration. Each step produces working, integrated code before moving to the next.

## Tasks

- [x] 1. Scaffold project structure and HTML skeleton
  - Create the `expense-tracker/` directory with `index.html`, `css/style.css`, and `js/app.js`
  - Add Tailwind CSS CDN `<script>` tag and Chart.js CDN `<script>` tag to `index.html`
  - Write semantic HTML sections: dashboard header with month display and navigation buttons, financial overview card area (three card slots), expense form, transaction list container, chart canvas, category management section, and budget input section
  - Add a theme toggle button in the header
  - Link `css/style.css` and `js/app.js` in `index.html`
  - _Requirements: 11.3, 11.4_

- [x] 2. Implement CSS theme variables and base styles
  - Define CSS custom properties for `--bg-primary`, `--text-primary`, `--card-bg`, and other semantic color tokens under `:root` in `css/style.css`
  - Add `[data-theme="dark"]` overrides for the same set of custom properties
  - Apply `mobile-first` base styles so the layout is usable at 320px viewport width
  - Add responsive breakpoint rules at 768px to expand the layout for wider viewports
  - _Requirements: 9.1, 9.3, 11.1, 11.2_

- [x] 3. Implement the Storage module (`loadData` / `saveData`)
  - In `js/app.js`, write `loadData(key, defaultValue)`: call `localStorage.getItem`, attempt `JSON.parse`, return `defaultValue` on null or parse error, catch `SecurityError` and `QuotaExceededError` and log to console
  - Write `saveData(key, value)`: call `localStorage.setItem(key, JSON.stringify(value))`, catch all exceptions and log, return `true`/`false`
  - Ensure neither function overwrites a valid existing key with an empty default
  - _Requirements: 1.1, 1.5, 1.6, 10.4_

  - [ ]* 3.1 Write property test — Property 1: Storage round-trip preserves data
    - **Property 1: Storage round-trip preserves data**
    - Use `fc.array(transactionArb)`, `fc.array(fc.string())`, and a dictionary arbitrary; for each generated value call `saveData` then `loadData` and assert deep equality
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.6, 8.1**

  - [ ]* 3.2 Write property test — Property 2: Corrupted Storage returns default without throwing
    - **Property 2: Corrupted Storage returns default without throwing**
    - Use `fc.string().filter(s => { try { JSON.parse(s); return false; } catch { return true; } })` to generate non-JSON strings; set the key directly with `localStorage.setItem`, call `loadData`, assert the return value equals `defaultValue` and no exception propagates
    - **Validates: Requirements 1.5**

- [x] 4. Implement the Validation module (`validateExpenseForm` / `sanitizeInput`)
  - Write `sanitizeInput(value)` returning a trimmed string
  - Write `validateExpenseForm({ name, amount, category, date })` returning `{ isValid, errors }` with per-field messages: "Item name is required", "Amount must be positive", "Please select a category", "Please select a date"
  - Validate `name` by trimming and checking non-empty; `amount` by parsing as number and checking > 0; `category` by checking non-empty string; `date` by checking valid ISO 8601 format
  - _Requirements: 2.4, 2.5, 2.6, 2.7_

  - [ ]* 4.1 Write property test — Property 6: Whitespace-only names are rejected
    - **Property 6: Whitespace-only names are rejected by validation**
    - Use `fc.string({ minLength: 1 }).map(s => s.replace(/\S/g, ' '))` to generate whitespace-only names; assert `validateExpenseForm` returns `isValid = false` with a non-empty `errors.name`
    - **Validates: Requirements 2.4**

  - [ ]* 4.2 Write property test — Property 7: Non-positive amounts are rejected
    - **Property 7: Non-positive amounts are rejected by validation**
    - Use `fc.oneof(fc.constant(0), fc.float({ max: -0.001 }))` for the amount; assert `validateExpenseForm` returns `isValid = false` with a non-empty `errors.amount`
    - **Validates: Requirements 2.5**

- [x] 5. Implement the Transaction module (`addTransaction` / `deleteTransaction`)
  - Declare the in-memory `transactions` array at module scope
  - Write `addTransaction(name, amount, category, date)`: generate a unique ID via `crypto.randomUUID()` with a `Date.now() + Math.random()` fallback, push the new object to `transactions`, call `saveData("transactions", transactions)`, and return the new transaction object
  - Write `deleteTransaction(id)`: filter the matching transaction from `transactions`, call `saveData`, return `true` if found or `false` otherwise
  - _Requirements: 2.1, 2.2, 2.3_

  - [ ]* 5.1 Write property test — Property 3: Transaction addition grows list by one
    - **Property 3: Transaction addition grows the list by one with correct data**
    - Generate a valid input record with `fc.record({ name: fc.string({ minLength: 1 }), amount: fc.float({ min: 1 }), category: fc.constantFrom(...defaultCategories), date: fc.date() })`; assert list length increases by exactly one and the new entry matches the inputs
    - **Validates: Requirements 2.1**

  - [ ]* 5.2 Write property test — Property 4: Transaction IDs are globally unique
    - **Property 4: Transaction IDs are globally unique**
    - Use `fc.array(validTransactionInputArb, { minLength: 2, maxLength: 20 })` to call `addTransaction` in sequence; assert all `id` values in the resulting list are distinct strings
    - **Validates: Requirements 2.2**

  - [ ]* 5.3 Write property test — Property 5: Deletion removes exactly the target
    - **Property 5: Transaction deletion removes exactly the target**
    - Use `fc.array(transactionArb, { minLength: 1 })` and pick a random element's `id`; call `deleteTransaction(id)` and assert the target is absent while all other transactions are unchanged
    - **Validates: Requirements 2.3**

- [x] 6. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement the Category module (`addCategory` / `deleteCategory`)
  - Declare the in-memory `categories` array; initialize to `["Food", "Transport", "Entertainment", "Bills", "Other"]` if Storage returns empty
  - Write `addCategory(name)`: trim, perform case-insensitive duplicate check, return `false` on duplicate, otherwise push and call `saveData("categories", categories)`, return `true`
  - Write `deleteCategory(name)`: check whether any transaction in `transactions` references the category; return `false` with a blocking message if used; otherwise remove it, call `saveData`, return `true`
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [ ]* 7.1 Write property test — Property 13: Category addition preserves uniqueness
    - **Property 13: Category addition preserves uniqueness (case-insensitive)**
    - Use `fc.string({ minLength: 1 })` for a base name; add it to the list, then try `addCategory` with a casing variant; assert it returns `false` and the list length is unchanged
    - **Validates: Requirements 7.2**

  - [ ]* 7.2 Write property test — Property 14: Category deletion respects referential integrity
    - **Property 14: Category deletion respects referential integrity**
    - Generate `fc.array(transactionArb)` and pick a category that IS referenced; assert `deleteCategory` returns `false`. Separately pick a category that is NOT referenced; assert `deleteCategory` returns `true` and removes the category
    - **Validates: Requirements 7.4, 7.5**

- [x] 8. Implement the Calculation module (`calculateMonthlySummary` / `filterTransactionsByMonth` / `formatCurrency`)
  - Write `filterTransactionsByMonth(transactions, monthKey)`: filter by parsing each transaction's `date` field and comparing the `"YYYY-MM"` prefix
  - Write `calculateMonthlySummary(transactions, monthKey)` returning `{ totalExpenses, transactionCount, categoryTotals, highestCategory, budgetUtilization }`; guard against zero budget (return 0% utilization) and empty arrays (return 0 for all aggregates, `null` for `highestCategory`); never produce `NaN` or `undefined`
  - Write `formatCurrency(amount)` using `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })`
  - _Requirements: 4.1, 4.2, 4.3, 5.1, 6.1, 6.3, 12.1, 12.2_

  - [ ]* 8.1 Write property test — Property 10: Monthly summary calculations are arithmetically correct
    - **Property 10: Monthly summary calculations are arithmetically correct**
    - Use `fc.array(transactionArb)` and `fc.float({ min: 0 })` for budget; assert `totalExpenses` equals the sum of `amount` fields, `transactionCount` equals filtered array length, each `categoryTotals` value equals per-category sum, `highestCategory` has the maximum total, and `budgetUtilization = (totalExpenses / budget) * 100`; assert no `NaN` or `undefined` even on empty input
    - **Validates: Requirements 4.1, 4.2, 4.3, 5.1, 6.1, 6.3**

  - [ ]* 8.2 Write property test — Property 16: Currency formatting round-trip is consistent
    - **Property 16: Currency formatting round-trip is consistent**
    - Use `fc.float({ min: 0.01, max: 1_000_000_000 })` to generate amounts; call `formatCurrency` immediately and again after a `saveData`/`loadData` round-trip of the numeric value; assert both formatted strings are identical
    - **Validates: Requirements 12.3**

- [x] 9. Implement the Budget module (`updateBudget` / `getBudget`)
  - Declare the in-memory `budgets` object
  - Write `getBudget(monthKey)` returning the numeric budget or `0` if not set
  - Write `updateBudget(monthKey, amount)`: validate `amount > 0` (return `false` with inline error on failure), set `budgets[monthKey] = amount`, call `saveData("budgets", budgets)`, trigger `updateDashboard()`, return `true`
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 10. Implement the UI rendering module (`updateDashboard` / `renderTransactions` / financial card warning logic)
  - Write `updateDashboard()`: call `calculateMonthlySummary`, update the three financial overview card DOM nodes using `textContent` with `formatCurrency` output; apply a CSS warning class to the Remaining Balance card when expenses exceed budget; apply a utilization warning indicator when utilization ≥ 80%; update the month header with a human-readable string (e.g., "December 2026")
  - Write `renderTransactions(categoryFilter = null)`: filter by current month and optional category, sort descending by date, clear the list container, build each row using `createElement` and `textContent` (never `innerHTML` with user data), show name + IDR amount + category badge + date + delete button, display empty-state message when list is empty
  - Attach delete button events via event delegation on the transaction list container
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 6.4, 10.1, 10.3_

  - [ ]* 10.1 Write property test — Property 8: Transaction list is always sorted newest first
    - **Property 8: Transaction list is always sorted newest first**
    - Use `fc.array(transactionArb, { minLength: 1 })`; apply the same sort comparator used in `renderTransactions` and assert each consecutive pair satisfies `a.date >= b.date`
    - **Validates: Requirements 3.1**

  - [ ]* 10.2 Write property test — Property 9: Category filter returns only matching transactions
    - **Property 9: Category filter returns only matching transactions**
    - Use `fc.array(transactionArb)` and `fc.constantFrom(...categories)` for the filter; apply the filter logic and assert every item in the result has `category === filterValue` and no item with a different category appears
    - **Validates: Requirements 3.2**

  - [ ]* 10.3 Write property test — Property 11: Budget exceeded triggers warning
    - **Property 11: Budget exceeded triggers warning**
    - Generate (budget, transactions) pairs where the sum of amounts exceeds the budget; call `calculateMonthlySummary` and assert the result signals a warning state (e.g., `totalExpenses > budget`)
    - **Validates: Requirements 4.4**

  - [ ]* 10.4 Write property test — Property 12: 80% utilization triggers utilization warning
    - **Property 12: 80% utilization triggers utilization warning**
    - Generate (budget, transactions) pairs where the sum of amounts is ≥ 80% of budget; assert `budgetUtilization >= 80`
    - **Validates: Requirements 4.5**

- [x] 11. Implement the Chart module (`renderChart`)
  - Write `renderChart()`: call `calculateMonthlySummary` to get `categoryTotals`; if no transactions exist, hide the canvas and show an empty-state placeholder; otherwise show the canvas, destroy any existing Chart.js instance stored in `chartInstance`, create a new `Chart` doughnut instance with category labels, amounts data, and a predefined distinct color palette; store the new instance in `chartInstance`
  - Adjust chart text/background colors based on the current theme value
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 12. Implement the Theme module (`toggleTheme`) and persistence
  - Write `toggleTheme()`: read `document.documentElement.dataset.theme`, toggle between `"light"` and `"dark"`, set `dataset.theme` to the new value, call `saveData("theme", newTheme)`
  - In `initializeApp`, load the saved theme with `loadData("theme", "light")` and apply it to `document.documentElement.dataset.theme` before the first render
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 12.1 Write property test — Property 15: Theme toggle is an involution
    - **Property 15: Theme toggle is an involution**
    - Use `fc.constantFrom("light", "dark")` as the starting theme; set `dataset.theme` to that value, call `toggleTheme` twice, and assert `dataset.theme` equals the original value
    - **Validates: Requirements 9.1**

- [x] 13. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Implement `initializeApp` and wire all event listeners
  - Write `initializeApp()`:
    1. Call `loadData` for `"transactions"`, `"categories"` (defaulting to the five default categories), `"budgets"`, and `"theme"`; assign results to the in-memory state variables
    2. Apply the loaded theme to `document.documentElement.dataset.theme`
    3. Set `currentMonth` to today's month in `"YYYY-MM"` format
    4. Bind the expense form `submit` event: run `validateExpenseForm`, show inline errors if invalid, call `addTransaction` and clear form fields on success
    5. Bind the category add button: call `addCategory`, show or clear the category error message
    6. Bind the category list using event delegation to handle delete button clicks: call `deleteCategory`, show or clear the blocking message
    7. Bind the budget update button: call `updateBudget`, show or clear the budget error message
    8. Bind the previous/next month navigation buttons: decrement/increment `currentMonth` and call `updateDashboard`
    9. Bind the category filter dropdown `change` event: call `renderTransactions(selectedValue)`
    10. Bind the theme toggle button: call `toggleTheme` then call `renderChart` to re-apply theme-aware chart colors
    11. Populate the category selector dropdown and category delete list from the in-memory `categories` array
    12. Call `updateDashboard()` for the initial render
  - Call `initializeApp()` via a `DOMContentLoaded` listener at the bottom of `js/app.js`
  - _Requirements: 1.1, 2.8, 6.2, 7.6, 8.3, 8.4_

- [x] 15. Implement inline form error display and form-reset behavior
  - For the expense form: add `<span>` error elements below each field with IDs or data attributes; populate them with `errors[field]` text using `textContent` on validation failure; clear them all after a successful submission
  - For the category form: show/clear a single error message element
  - For the budget input: show/clear a single error message element
  - Ensure all error elements use `role="alert"` or `aria-live="polite"` for screen-reader accessibility
  - After a successful expense form submission, reset all form fields to their empty/default state
  - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.8, 7.2, 7.3, 7.5, 8.2, 10.1_

- [x] 16. Apply security constraints throughout the codebase
  - Audit every location where user-supplied data is written to the DOM; replace any `innerHTML` usage with `textContent`, `setAttribute`, or explicit `createElement` + property setters
  - Remove any `eval()` or `Function()` calls; confirm none exist
  - Verify that Storage read/write exceptions are always caught and logged, never propagated to the global error handler
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [x] 17. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Property tests use [fast-check](https://github.com/dubzzz/fast-check); run them with a test runner that can import ES modules (e.g., Vitest with `--run`).
- UI rendering tests (Tasks 10–12) validate the pure calculation and sort/filter logic extracted from rendering functions; full DOM rendering tests are covered by manual browser testing.
- Checkpoints at Tasks 6, 13, and 17 verify cumulative progress before moving to the next phase.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3.1", "3.2"] },
    { "id": 2, "tasks": ["4.1", "4.2", "5.1", "5.2", "5.3"] },
    { "id": 3, "tasks": ["6"] },
    { "id": 4, "tasks": ["7.1", "7.2", "8.1", "8.2", "9"] },
    { "id": 5, "tasks": ["10.1", "10.2", "10.3", "10.4", "11"] },
    { "id": 6, "tasks": ["12.1"] },
    { "id": 7, "tasks": ["13"] },
    { "id": 8, "tasks": ["14"] },
    { "id": 9, "tasks": ["15", "16"] },
    { "id": 10, "tasks": ["17"] }
  ]
}
```
