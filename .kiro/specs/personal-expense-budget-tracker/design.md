# Design Document

## Overview

The Personal Expense Budget Tracker is a client-side web application that runs entirely in the browser without any backend infrastructure. It provides users with a mobile-first interface to record expenses, categorize spending, set monthly budgets, and visualize financial patterns through interactive charts and summaries. All data persists locally using the browser's LocalStorage API, ensuring zero dependency on external services or authentication systems.

The application follows a single-page architecture with vanilla JavaScript ES6+ handling all business logic, Tailwind CSS providing responsive styling, and Chart.js rendering category-based spending visualizations. The design prioritizes simplicity, security (safe DOM manipulation), and accessibility across mobile and desktop viewports.

### Core Design Principles

1. **Zero-Build Philosophy**: The entire application runs by opening `index.html` in a browser — no transpilation, bundling, or local server required.
2. **Mobile-First Responsive Design**: All UI components are designed for narrow viewports (320px minimum) and progressively enhance for larger screens.
3. **Fail-Safe Data Persistence**: LocalStorage operations include error handling and corruption recovery to prevent data loss from quota limits or storage API failures.
4. **Pure Function Architecture**: Business logic is separated into pure functions for calculations, validation, and formatting, making the codebase testable and predictable.
5. **Security by Default**: All user input is treated as untrusted and rendered using safe DOM methods (`textContent`, attribute setters) to prevent injection attacks.

---

## Architecture

### Application Structure

The application is organized into three tiers:

1. **Presentation Layer** (HTML + Tailwind CSS)
   - `index.html`: Contains semantic markup for the dashboard, expense form, transaction list, chart canvas, category management UI, and budget controls
   - `css/style.css`: Houses custom CSS for theme variables (dark/light mode) and any Tailwind overrides

2. **Business Logic Layer** (JavaScript ES6+)
   - `js/app.js`: Single JavaScript file containing all application logic, organized into functional modules:
     - **Storage Module**: `loadData()`, `saveData()`, handles LocalStorage I/O with error recovery
     - **Transaction Module**: `addTransaction()`, `deleteTransaction()`, manages expense records
     - **Category Module**: `manageCategories()`, handles custom category CRUD operations
     - **Budget Module**: `updateBudget()`, manages monthly budget settings
     - **Calculation Module**: `calculateMonthlySummary()`, pure functions for financial aggregations
     - **UI Module**: `updateDashboard()`, `renderTransactions()`, `renderChart()`, DOM update functions
     - **Theme Module**: `toggleTheme()`, manages dark/light mode persistence
     - **Validation Module**: Input sanitization and form validation logic
     - **Initialization**: `initializeApp()`, application bootstrap and event binding

3. **Data Layer** (Browser LocalStorage)
   - Three persistent keys:
     - `"transactions"`: JSON array of transaction objects
     - `"categories"`: JSON array of category strings
     - `"budgets"`: JSON object mapping `"YYYY-MM"` keys to numeric budget values

### Data Flow

```
User Interaction (UI Events)
    ↓
Event Handlers (Validation)
    ↓
Business Logic (Pure Functions)
    ↓
State Update (In-Memory Objects)
    ↓
Storage Sync (LocalStorage Write)
    ↓
UI Re-render (DOM Updates)
```

**Key Characteristics:**
- **Unidirectional Flow**: User actions trigger a predictable cascade: validate → compute → persist → render.
- **Immediate Persistence**: Every state-changing operation (add transaction, update budget, toggle theme) writes to LocalStorage before updating the UI, ensuring data safety.
- **Stateless Rendering**: UI render functions are idempotent — they read from the current in-memory state and produce the same DOM structure for the same input.

### Month Selection State

The application maintains a "current month" selection in memory (not persisted to Storage). This state controls which transactions are displayed, which budget is shown, and which month's summary is calculated. Month navigation buttons (previous/next) update this in-memory state and trigger a full dashboard re-render.

---

## Components and Interfaces

### 1. Storage Module

**Purpose**: Abstract LocalStorage I/O with error handling and data integrity checks.

**Core Functions**:

```javascript
function loadData(key, defaultValue)
```
- **Input**: `key` (string), `defaultValue` (any)
- **Output**: Parsed JSON value or `defaultValue` if key is missing/corrupt
- **Behavior**:
  - Calls `localStorage.getItem(key)`
  - Attempts `JSON.parse(value)`
  - On parse error or null, returns `defaultValue`
  - Catches `SecurityError` or `QuotaExceededError`, logs to console, returns `defaultValue`

```javascript
function saveData(key, value)
```
- **Input**: `key` (string), `value` (any JSON-serializable)
- **Output**: Boolean success indicator
- **Behavior**:
  - Calls `localStorage.setItem(key, JSON.stringify(value))`
  - Catches exceptions, logs error, returns `false`
  - Returns `true` on success

**Data Integrity Rules**:
- Never overwrite existing valid data with an empty default during load
- If a Storage key contains unparseable data, discard it and initialize to default
- Log all Storage errors to console for debugging without crashing the app

---

### 2. Transaction Module

**Purpose**: Manage the lifecycle of expense transactions.

**Core Functions**:

```javascript
function addTransaction(name, amount, category, date)
```
- **Input**: `name` (string), `amount` (number), `category` (string), `date` (ISO date string)
- **Output**: Transaction object `{ id, name, amount, category, date }`
- **Behavior**:
  - Generate unique ID using `crypto.randomUUID()` or `Date.now() + Math.random()` fallback
  - Create transaction object
  - Append to in-memory transactions array
  - Call `saveData("transactions", transactions)`
  - Return the new transaction object

```javascript
function deleteTransaction(id)
```
- **Input**: `id` (string)
- **Output**: Boolean success indicator
- **Behavior**:
  - Filter out the transaction with matching `id` from in-memory array
  - Call `saveData("transactions", transactions)`
  - Return `true` if transaction was found and removed, `false` otherwise

**Validation Rules** (enforced before calling `addTransaction`):
- `name`: non-empty string after trimming
- `amount`: positive number (> 0)
- `category`: non-empty string, must exist in categories array
- `date`: valid ISO 8601 date string (YYYY-MM-DD)

---

### 3. Category Module

**Purpose**: Manage user-defined spending categories.

**Core Functions**:

```javascript
function addCategory(name)
```
- **Input**: `name` (string)
- **Output**: Boolean success indicator
- **Behavior**:
  - Trim and normalize `name`
  - Check for duplicate (case-insensitive) in categories array
  - If duplicate, return `false` and display error message
  - Append `name` to categories array
  - Call `saveData("categories", categories)`
  - Return `true`

```javascript
function deleteCategory(name)
```
- **Input**: `name` (string)
- **Output**: Boolean success indicator
- **Behavior**:
  - Check if any transaction in storage uses this category
  - If used, return `false` and display blocking message
  - Remove `name` from categories array
  - Call `saveData("categories", categories)`
  - Return `true`

**Default Categories**: Initialize with `["Food", "Transport", "Entertainment", "Bills", "Other"]` if Storage is empty.

---

### 4. Budget Module

**Purpose**: Manage monthly budget settings.

**Core Functions**:

```javascript
function updateBudget(monthKey, amount)
```
- **Input**: `monthKey` (string "YYYY-MM"), `amount` (number)
- **Output**: Boolean success indicator
- **Behavior**:
  - Validate `amount > 0`
  - Update `budgets[monthKey] = amount`
  - Call `saveData("budgets", budgets)`
  - Trigger `updateDashboard()` to recalculate financial cards
  - Return `true` on success

```javascript
function getBudget(monthKey)
```
- **Input**: `monthKey` (string "YYYY-MM")
- **Output**: Number (budget amount or 0 if not set)

---

### 5. Calculation Module

**Purpose**: Pure functions for financial aggregations. These functions are deterministic and have no side effects.

```javascript
function calculateMonthlySummary(transactions, monthKey)
```
- **Input**: `transactions` (array), `monthKey` (string "YYYY-MM")
- **Output**: Object with shape:
  ```javascript
  {
    totalExpenses: number,
    transactionCount: number,
    categoryTotals: { [category]: number },
    highestCategory: string | null,
    budgetUtilization: number  // percentage
  }
  ```
- **Behavior**:
  - Filter transactions by month (parse `date` field, extract "YYYY-MM")
  - Sum `amount` fields for `totalExpenses`
  - Count filtered transactions for `transactionCount`
  - Group by `category` and sum amounts for `categoryTotals`
  - Identify category with maximum total for `highestCategory`
  - Calculate `budgetUtilization = (totalExpenses / budget) * 100`

```javascript
function filterTransactionsByMonth(transactions, monthKey)
```
- **Input**: `transactions` (array), `monthKey` (string "YYYY-MM")
- **Output**: Filtered array of transactions matching the month

```javascript
function formatCurrency(amount)
```
- **Input**: `amount` (number)
- **Output**: String formatted as IDR (e.g., "Rp 150.000")
- **Behavior**: Use `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })`

---

### 6. UI Module

**Purpose**: Render functions that update the DOM based on application state.

```javascript
function updateDashboard()
```
- **Behavior**:
  - Calculate current month summary using `calculateMonthlySummary()`
  - Render financial overview cards (Total Budget, Total Expenses, Remaining Balance)
  - Apply warning styles if budget exceeded or ≥80% utilization
  - Update month header with human-readable format (e.g., "December 2026")
  - Call `renderTransactions()` and `renderChart()`

```javascript
function renderTransactions(categoryFilter = null)
```
- **Input**: `categoryFilter` (string | null)
- **Behavior**:
  - Filter transactions by current month and optional category
  - Sort by date descending (newest first)
  - Clear transaction list container
  - For each transaction, create DOM elements using `createElement` and `textContent`
  - Display: name, formatted amount, category badge, formatted date
  - Attach delete button with event listener calling `deleteTransaction(id)`
  - If list is empty, display empty-state message

```javascript
function renderChart()
```
- **Behavior**:
  - Calculate category totals for current month
  - If no transactions, display empty-state placeholder and skip chart rendering
  - Create Chart.js doughnut chart with:
    - Labels: category names
    - Data: category totals
    - Colors: distinct palette (use predefined color array cycling through categories)
  - If chart instance exists, destroy previous instance before creating new one
  - Theme-aware colors: adjust chart background and text colors based on current theme

---

### 7. Theme Module

**Purpose**: Toggle and persist dark/light mode.

```javascript
function toggleTheme()
```
- **Behavior**:
  - Read current theme from `document.documentElement.dataset.theme`
  - Toggle between `"light"` and `"dark"`
  - Set `document.documentElement.dataset.theme` to new value
  - Call `saveData("theme", newTheme)`
  - Apply corresponding CSS custom property overrides (if using CSS variables for theme)

**CSS Strategy**:
- Define CSS custom properties for theme colors:
  ```css
  :root {
    --bg-primary: #ffffff;
    --text-primary: #1f2937;
    --card-bg: #f9fafb;
    /* ... more variables ... */
  }
  
  [data-theme="dark"] {
    --bg-primary: #1f2937;
    --text-primary: #f9fafb;
    --card-bg: #374151;
    /* ... dark overrides ... */
  }
  ```
- Tailwind utility classes can reference these variables via arbitrary values or custom config (not needed with CDN, use inline styles if necessary)

---

### 8. Validation Module

**Purpose**: Sanitize and validate user input before processing.

```javascript
function validateExpenseForm(formData)
```
- **Input**: `formData` object `{ name, amount, category, date }`
- **Output**: Object `{ isValid: boolean, errors: { field: message } }`
- **Validation Rules**:
  - `name`: trim, check non-empty → error: "Item name is required"
  - `amount`: parse as number, check > 0 → error: "Amount must be positive"
  - `category`: check non-empty and exists in categories array → error: "Please select a category"
  - `date`: check valid ISO 8601 format → error: "Please select a date"

```javascript
function sanitizeInput(value)
```
- **Input**: `value` (string)
- **Output**: Trimmed string
- **Behavior**: Trim whitespace, no additional escaping needed since we use `textContent` for rendering

**Security Principle**: Never use `innerHTML` with user-supplied data. Always use `textContent`, `setAttribute()`, or `createElement()` with explicit property setters.

---

### 9. Initialization Module

**Purpose**: Bootstrap the application on page load.

```javascript
function initializeApp()
```
- **Behavior**:
  1. Call `loadData("transactions", [])` to restore transactions
  2. Call `loadData("categories", defaultCategories)` to restore categories
  3. Call `loadData("budgets", {})` to restore monthly budgets
  4. Call `loadData("theme", "light")` and apply theme
  5. Set current month to today's month (new Date() → extract "YYYY-MM")
  6. Bind event listeners:
     - Expense form submit → validate and call `addTransaction()`
     - Category add button → call `addCategory()`
     - Category delete buttons → call `deleteCategory()`
     - Budget update button → call `updateBudget()`
     - Month navigation buttons → update current month and call `updateDashboard()`
     - Theme toggle button → call `toggleTheme()`
     - Category filter dropdown → call `renderTransactions(selectedCategory)`
  7. Call `updateDashboard()` to perform initial render

**Event Delegation**: For dynamically created elements (transaction delete buttons), use event delegation by attaching a single listener to the transaction list container and checking `event.target` for button clicks.

---

## Data Models

### Transaction

**Shape**:
```javascript
{
  id: string,          // Unique identifier (UUID or timestamp-based)
  name: string,        // Item description (e.g., "Grocery shopping")
  amount: number,      // Expense amount in numeric form (e.g., 150000)
  category: string,    // Category label (e.g., "Food")
  date: string         // ISO 8601 date (YYYY-MM-DD)
}
```

**Storage Key**: `"transactions"`  
**Storage Format**: JSON array of transaction objects

**Invariants**:
- `id` is unique across all transactions
- `amount` is always positive (> 0)
- `category` exists in the categories array at the time of creation
- `date` is a valid ISO 8601 date string

---

### Category

**Shape**: Simple string value (e.g., `"Food"`)

**Storage Key**: `"categories"`  
**Storage Format**: JSON array of unique category strings

**Invariants**:
- No duplicate categories (case-insensitive uniqueness)
- Category strings are non-empty after trimming
- A category cannot be deleted if any transaction references it

**Default Value**: `["Food", "Transport", "Entertainment", "Bills", "Other"]`

---

### Monthly Budget

**Shape**:
```javascript
{
  "2026-12": 5000000,
  "2027-01": 4500000,
  // ... more month keys
}
```

**Storage Key**: `"budgets"`  
**Storage Format**: JSON object mapping `"YYYY-MM"` strings to numeric budget amounts

**Invariants**:
- Budget amounts are always positive (> 0)
- Month keys follow "YYYY-MM" format
- Missing month keys are treated as zero budget

---

### Theme Preference

**Shape**: String literal `"light"` or `"dark"`

**Storage Key**: `"theme"`  
**Storage Format**: JSON string

**Default Value**: `"light"`

---

### Application State (In-Memory Only)

The following state is maintained in JavaScript memory and not persisted:

```javascript
{
  currentMonth: string,           // "YYYY-MM" of the month being viewed
  chartInstance: Chart | null,    // Chart.js instance for cleanup
  transactions: Array,            // Loaded from Storage
  categories: Array,              // Loaded from Storage
  budgets: Object,                // Loaded from Storage
  theme: string                   // Loaded from Storage
}
```

---

## Correctness Properties


*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Storage round-trip preserves data

*For any* valid array of transactions, array of category strings, or budget object, saving it to Storage via `saveData` and then loading it back via `loadData` SHALL produce a value that is deeply equal to the original saved value.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.6, 8.1**

### Property 2: Corrupted Storage returns default without throwing

*For any* string that is not valid JSON (i.e., calling `JSON.parse` on it throws a SyntaxError), calling `loadData(key, defaultValue)` after placing that string in localStorage under `key` SHALL return `defaultValue` and SHALL NOT throw an unhandled exception.

**Validates: Requirements 1.5**

### Property 3: Transaction addition grows the list by one with correct data

*For any* transaction list and any valid input tuple (non-empty name, positive amount, existing category, valid ISO date), calling `addTransaction` SHALL increase the transaction list length by exactly one, and the new entry SHALL have `name`, `amount`, `category`, and `date` fields equal to the provided inputs.

**Validates: Requirements 2.1**

### Property 4: Transaction IDs are globally unique

*For any* sequence of `addTransaction` calls on the same transaction list, all resulting `id` values in the list SHALL be distinct strings with no two transactions sharing the same ID.

**Validates: Requirements 2.2**

### Property 5: Transaction deletion removes exactly the target

*For any* non-empty transaction list and any transaction in that list, calling `deleteTransaction(id)` SHALL produce a list that does not contain the transaction with that ID, and all other transactions SHALL remain unchanged.

**Validates: Requirements 2.3**

### Property 6: Whitespace-only names are rejected by validation

*For any* string composed entirely of whitespace characters (spaces, tabs, newlines), calling `validateExpenseForm` with that string as `name` SHALL return `isValid = false` with a non-empty error message for the `name` field.

**Validates: Requirements 2.4**

### Property 7: Non-positive amounts are rejected by validation

*For any* number that is less than or equal to zero, calling `validateExpenseForm` with that value as `amount` SHALL return `isValid = false` with a non-empty error message for the `amount` field.

**Validates: Requirements 2.5**

### Property 8: Transaction list is always sorted newest first

*For any* array of transactions with varying date values, the array produced by the sort step in `renderTransactions` SHALL have each transaction's date greater than or equal to the date of the transaction immediately following it (descending date order).

**Validates: Requirements 3.1**

### Property 9: Category filter returns only matching transactions

*For any* transaction list and any category string, applying the category filter SHALL produce a sub-array where every transaction's `category` field equals the filter value, and no transaction with a different category appears.

**Validates: Requirements 3.2**

### Property 10: Monthly summary calculations are arithmetically correct

*For any* array of transactions belonging to a given month and a numeric budget, `calculateMonthlySummary` SHALL produce:
- `totalExpenses` equal to the sum of all `amount` fields
- `transactionCount` equal to the length of the filtered array
- each value in `categoryTotals` equal to the sum of `amount` fields for that category
- `highestCategory` equal to the category key with the maximum value in `categoryTotals`
- `budgetUtilization` equal to `(totalExpenses / budget) * 100`
- no field containing `NaN` or `undefined` even when the transaction array is empty

**Validates: Requirements 4.1, 4.2, 4.3, 5.1, 6.1, 6.3**

### Property 11: Budget exceeded triggers warning

*For any* (budget, transactions) pair where the sum of transaction amounts exceeds the budget, the financial overview rendering logic SHALL mark the Remaining Balance card with a warning state (via CSS class or `data-*` attribute).

**Validates: Requirements 4.4**

### Property 12: 80% utilization triggers utilization warning

*For any* (budget, transactions) pair where the sum of transaction amounts is greater than or equal to 80% of the budget, the budget utilization display SHALL include a warning indicator.

**Validates: Requirements 4.5**

### Property 13: Category addition preserves uniqueness (case-insensitive)

*For any* existing category list and any string whose lowercase form already matches a lowercase-normalized category in the list, calling `addCategory` SHALL return `false`, leave the list unchanged, and SHALL NOT add a duplicate entry.

**Validates: Requirements 7.2**

### Property 14: Category deletion respects referential integrity

*For any* category that is referenced by at least one transaction in the transactions array, calling `deleteCategory` SHALL return `false` and leave the category list unchanged. For any category that is not referenced by any transaction, calling `deleteCategory` SHALL return `true` and remove the category from the list.

**Validates: Requirements 7.4, 7.5**

### Property 15: Theme toggle is an involution

*For any* theme value (`"light"` or `"dark"`), applying `toggleTheme` twice SHALL restore the theme to its original value.

**Validates: Requirements 9.1**

### Property 16: Currency formatting round-trip is consistent

*For any* positive numeric amount, formatting it with `formatCurrency`, then storing the original numeric amount in Storage, then retrieving it and formatting it again, SHALL produce the same IDR-formatted string both times.

**Validates: Requirements 12.3**

---

## Error Handling

### Storage Failures

| Scenario | Recovery Strategy |
|---|---|
| `localStorage.getItem` throws `SecurityError` | Catch, log to console, return `defaultValue` |
| `JSON.parse` throws `SyntaxError` on corrupted data | Catch, log to console, return `defaultValue` |
| `localStorage.setItem` throws `QuotaExceededError` | Catch, log to console, return `false` from `saveData`, continue with in-memory state |
| Storage disabled (private browsing mode) | Same as `SecurityError` — app runs in memory-only mode |

**Principle**: Storage failures are non-fatal. The application continues operating with in-memory state and displays no error to the user, but logs details for debugging.

### Validation Errors

| Scenario | Display Strategy |
|---|---|
| Empty/whitespace item name | Show inline error below name field; prevent form submit |
| Non-positive or non-numeric amount | Show inline error below amount field; prevent form submit |
| No category selected | Show inline error below category dropdown; prevent form submit |
| No date selected | Show inline error below date field; prevent form submit |
| Duplicate category name | Show error message in category form area |
| Delete category with transactions | Show blocking message explaining why deletion is prevented |
| Non-positive budget value | Show inline error below budget input |

**Principle**: Validation errors are shown inline next to the offending field. All error messages are cleared on successful form submission.

### Chart Rendering Failures

If Chart.js fails to initialize or render (e.g., canvas not found, library not loaded), the error is caught and the chart container displays a fallback message. The rest of the dashboard remains functional.

### NaN / Undefined Guards

All arithmetic operations in `calculateMonthlySummary` guard against division by zero (budget = 0 → utilization = 0%) and empty arrays (no transactions → all aggregates = 0). No `NaN` or `undefined` values are ever written to the DOM.

---

## Testing Strategy

### Dual Testing Approach

This feature combines **unit tests** for specific behaviors and **property-based tests** for universal invariants. The pure functions in the Calculation, Validation, and Storage modules are ideal candidates for property-based testing because:
- They have clear input/output contracts
- Their behavior must hold across a wide range of generated inputs
- Edge cases (empty arrays, zero values, special characters in names) are naturally exercised by random generation

UI rendering tests use example-based assertions since DOM behavior is not amenable to universal quantification.

### Property-Based Testing

**Library**: [fast-check](https://github.com/dubzzz/fast-check) for JavaScript property-based testing

**Configuration**: Each property test runs a minimum of **100 iterations** with randomly generated inputs.

**Property Test Tag Format**:
```
// Feature: personal-expense-budget-tracker, Property {N}: {property_text}
```

**Tests to implement**:

| Property | Function Under Test | Generator Strategy |
|---|---|---|
| Property 1: Storage round-trip | `saveData` / `loadData` | `fc.array(transactionArb)`, `fc.array(fc.string())`, `fc.dictionary(...)` |
| Property 2: Corrupted Storage | `loadData` | `fc.string().filter(s => !isValidJSON(s))` |
| Property 3: Transaction addition | `addTransaction` | `fc.record({ name: fc.string({minLength:1}), amount: fc.float({min:1}), category: fc.constantFrom(...), date: fc.date() })` |
| Property 4: Unique IDs | `addTransaction` (repeated) | `fc.array(validTransactionInputArb, {minLength: 2, maxLength: 20})` |
| Property 5: Deletion removes target | `deleteTransaction` | `fc.array(transactionArb, {minLength:1})` + pick random element |
| Property 6: Whitespace name rejection | `validateExpenseForm` | `fc.string({ minLength: 1 }).map(s => s.replace(/\S/g, ' '))` |
| Property 7: Non-positive amount rejection | `validateExpenseForm` | `fc.oneof(fc.constant(0), fc.float({max:-0.001}))` |
| Property 8: Newest-first sort | sort step of `renderTransactions` | `fc.array(transactionArb, {minLength:1})` |
| Property 9: Category filter | filter step of `renderTransactions` | `fc.array(transactionArb)` + `fc.constantFrom(...categories)` |
| Property 10: Monthly summary math | `calculateMonthlySummary` | `fc.array(transactionArb)` + `fc.float({min:0})` for budget |
| Property 11: Budget exceeded warning | `calculateMonthlySummary` + render | pairs where sum > budget |
| Property 12: 80% utilization warning | `calculateMonthlySummary` + render | pairs where sum >= 0.8 * budget |
| Property 13: Case-insensitive uniqueness | `addCategory` | `fc.string({minLength:1})` for category, vary casing |
| Property 14: Referential integrity | `deleteCategory` | `fc.array(transactionArb)` + pick referenced/unreferenced category |
| Property 15: Theme toggle involution | `toggleTheme` | `fc.constantFrom("light", "dark")` |
| Property 16: Currency round-trip | `formatCurrency` | `fc.float({min: 0.01, max: 1_000_000_000})` |

### Unit Tests (Example-Based)

Focus on specific behaviors not covered by property tests:

- **Happy path**: Submit valid expense form → transaction appears in list
- **Empty state**: Empty transaction list → empty-state message shown
- **Budget prompt**: No budget set for month → prompt message shown
- **Chart.js integration**: Transactions exist → chart canvas is rendered
- **Month navigation**: Click next/previous → current month changes and dashboard updates
- **Form reset**: Successful submission → all form fields cleared
- **Default categories**: First load with empty Storage → default category list populated

### Integration Tests (Browser-Level)

Using a tool like Playwright or manual testing:

- Open `index.html` directly (no server) → app loads correctly
- Add a transaction → reload page → transaction still appears (LocalStorage persistence)
- Set a budget → reload → budget still shown
- Toggle dark mode → reload → dark mode restored
- Corrupt a LocalStorage key manually → reload → app recovers gracefully

### Manual Accessibility Checks

- Tab navigation through all form fields
- Form error messages announced by screen reader (use `role="alert"` or `aria-live`)
- Color contrast for warning states in both light and dark themes
- Touch target sizes minimum 44×44px on mobile viewport
