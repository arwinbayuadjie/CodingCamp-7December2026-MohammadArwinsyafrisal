/**
 * Personal Expense & Budget Tracker
 * Vanilla JS ES6+ — no build step required.
 * Open index.html directly in a browser to run.
 */

// ============================================================
// Storage Module
// ============================================================

/**
 * Load data from localStorage.
 *
 * Returns the parsed value stored under `key`, or `defaultValue` if:
 *   - the key does not exist (getItem returns null)
 *   - the stored string is not valid JSON (SyntaxError on parse)
 *   - localStorage access is denied (SecurityError)
 *   - localStorage is unavailable (any other access error)
 *
 * Never overwrites a valid existing key with an empty default.
 *
 * @param {string} key
 * @param {*} defaultValue
 * @returns {*}
 */
function loadData(key, defaultValue) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return defaultValue;
    }
    return JSON.parse(raw);
  } catch (err) {
    if (err instanceof SyntaxError) {
      // Corrupted/unparseable data — discard and return default (Req 1.5)
      console.error(`[Storage] Failed to parse data for key "${key}":`, err.message);
    } else if (err.name === 'SecurityError') {
      // Access denied (e.g. sandboxed iframe, private browsing restriction)
      console.error(`[Storage] SecurityError reading key "${key}":`, err.message);
    } else if (err.name === 'QuotaExceededError') {
      // Unlikely on a read but guard it anyway
      console.error(`[Storage] QuotaExceededError reading key "${key}":`, err.message);
    } else {
      console.error(`[Storage] Unexpected error reading key "${key}":`, err.message);
    }
    return defaultValue;
  }
}

/**
 * Save data to localStorage.
 *
 * Serialises `value` to JSON and writes it under `key`.
 * Catches all exceptions (SecurityError, QuotaExceededError, etc.),
 * logs a descriptive message to the console, and returns false so
 * callers can detect failure without an unhandled throw.
 *
 * @param {string} key
 * @param {*} value  — must be JSON-serialisable
 * @returns {boolean}  true on success, false on any failure
 */
function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    if (err.name === 'QuotaExceededError') {
      console.error(`[Storage] QuotaExceededError writing key "${key}":`, err.message);
    } else if (err.name === 'SecurityError') {
      console.error(`[Storage] SecurityError writing key "${key}":`, err.message);
    } else {
      console.error(`[Storage] Failed to save key "${key}":`, err.message);
    }
    return false;
  }
}

// ============================================================
// Validation Module
// ============================================================

/**
 * Sanitize a user-supplied string by trimming surrounding whitespace.
 *
 * No HTML escaping is applied here because all user data is inserted into
 * the DOM via `textContent` or explicit property setters (never innerHTML),
 * so plain trimming is sufficient.
 *
 * @param {string} value
 * @returns {string}
 */
function sanitizeInput(value) {
  return String(value).trim();
}

/**
 * Validate the expense form fields before submission.
 *
 * Rules:
 *  - name    : must be non-empty after trimming            → "Item name is required"
 *  - amount  : must parse to a number greater than 0       → "Amount must be positive"
 *  - category: must be a non-empty string                  → "Please select a category"
 *  - date    : must match the ISO 8601 YYYY-MM-DD pattern  → "Please select a date"
 *
 * @param {{ name: string, amount: string|number, category: string, date: string }} formData
 * @returns {{ isValid: boolean, errors: { name?: string, amount?: string, category?: string, date?: string } }}
 */
function validateExpenseForm({ name, amount, category, date }) {
  const errors = {};

  // --- name ---
  if (sanitizeInput(name).length === 0) {
    errors.name = 'Item name is required';
  }

  // --- amount ---
  const MAX_AMOUNT = 999_999_999_999_999;
  const parsedAmount = Math.trunc(Number(amount));
  if (isNaN(parsedAmount) || parsedAmount <= 0 || parsedAmount > MAX_AMOUNT) {
    errors.amount = 'Amount must be a whole number between 1 and 999,999,999,999,999';
  }

  // --- category ---
  if (typeof category !== 'string' || sanitizeInput(category).length === 0) {
    errors.category = 'Please select a category';
  }

  // --- date (ISO 8601 YYYY-MM-DD) ---
  const ISO_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  if (typeof date !== 'string' || !ISO_DATE_RE.test(sanitizeInput(date))) {
    errors.date = 'Please select a date';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

// ============================================================
// Budget Module
// ============================================================

/**
 * In-memory store mapping "YYYY-MM" keys to positive numeric budget amounts.
 * Populated from LocalStorage during initializeApp() (Task 14).
 * @type {Object.<string, number>}
 */
let budgets = {};

/**
 * Return the numeric budget for the given month, or 0 if none has been set.
 *
 * @param {string} monthKey  — "YYYY-MM"
 * @returns {number}
 */
function getBudget(monthKey) {
  return budgets[monthKey] ?? 0;
}

/**
 * Set or update the monthly budget for `monthKey`.
 *
 * Validates that `amount` is a positive number.  On failure it sets an inline
 * error on the budget input element (id="budget-error") and returns false.
 * On success it persists the change to Storage and re-renders the dashboard.
 *
 * @param {string} monthKey  — "YYYY-MM"
 * @param {number} amount    — must be > 0
 * @returns {boolean}  true on success, false on validation failure
 */
function updateBudget(monthKey, amount) {
  const errorEl = document.getElementById('error-budget');

  const MAX_BUDGET = 999_999_999_999_999;
  const wholeAmount = Math.trunc(amount);
  if (typeof amount !== 'number' || isNaN(wholeAmount) || wholeAmount <= 0 || wholeAmount > MAX_BUDGET) {
    if (errorEl) {
      errorEl.textContent = 'Budget must be a whole number between 1 and 999,999,999,999,999';
      errorEl.classList.remove('hidden');
    }
    return false;
  }
  amount = wholeAmount;

  // Clear any previous error
  if (errorEl) {
    errorEl.textContent = '';
  }

  budgets[monthKey] = amount;
  saveData('budgets', budgets);
  updateDashboard();
  return true;
}

// ============================================================
// Transaction Module
// ============================================================

/**
 * In-memory store of all expense transactions.
 * Each entry has the shape: { id, name, amount, category, date }.
 * Populated from LocalStorage during initializeApp() (Task 14).
 * @type {Array<{id: string, name: string, amount: number, category: string, date: string}>}
 */
let transactions = [];

/**
 * Add a new transaction to the in-memory list and persist it to Storage.
 *
 * Generates a unique string ID using `crypto.randomUUID()` when available,
 * falling back to a `Date.now() + Math.random()` string to guarantee
 * uniqueness across all existing transactions (Req 2.2).
 *
 * @param {string} name      - Non-empty item description
 * @param {number} amount    - Positive numeric expense amount
 * @param {string} category  - Existing category label
 * @param {string} date      - ISO 8601 date string (YYYY-MM-DD)
 * @returns {{ id: string, name: string, amount: number, category: string, date: string }}
 */
function addTransaction(name, amount, category, date) {
  // Generate a unique ID (Req 2.2)
  let id;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    id = crypto.randomUUID();
  } else {
    id = String(Date.now()) + String(Math.random());
  }

  const transaction = { id, name, amount, category, date };

  transactions.push(transaction);
  saveData('transactions', transactions);

  return transaction;
}

/**
 * Delete the transaction with the given `id` from the in-memory list and
 * persist the updated list to Storage.
 *
 * @param {string} id - The unique ID of the transaction to remove
 * @returns {boolean} `true` if a matching transaction was found and removed,
 *                    `false` if no transaction with that ID exists
 */
function deleteTransaction(id) {
  const originalLength = transactions.length;

  transactions = transactions.filter((t) => t.id !== id);

  const wasFound = transactions.length < originalLength;
  saveData('transactions', transactions);

  return wasFound;
}

// ============================================================
// Category Module
// ============================================================

/**
 * Default category list used when Storage contains no saved categories.
 * @type {string[]}
 */
const DEFAULT_CATEGORIES = ['Food', 'Transport', 'Entertainment', 'Bills', 'Other'];

/**
 * In-memory list of spending categories.
 * Initialized from Storage in initializeApp(); falls back to DEFAULT_CATEGORIES
 * when Storage is empty (Req 7.6).
 * @type {string[]}
 */
let categories = [];

/**
 * Add a new category to the in-memory list and persist it to Storage.
 *
 * Steps:
 *  1. Trim the supplied name.
 *  2. Perform a case-insensitive duplicate check against the existing list.
 *  3. If a duplicate is found, return `false` without modifying the list (Req 7.2).
 *  4. Otherwise push the trimmed name, call `saveData`, and return `true` (Req 7.1).
 *
 * Note: empty-name validation (Req 7.3) is enforced by the UI layer before
 * calling this function; `addCategory` trusts that the name is non-empty.
 *
 * @param {string} name  - The new category name to add
 * @returns {boolean}  `true` if the category was added, `false` on duplicate
 */
function addCategory(name) {
  const trimmed = sanitizeInput(name);
  const lowerTrimmed = trimmed.toLowerCase();

  // Case-insensitive duplicate check (Req 7.2)
  const isDuplicate = categories.some((cat) => cat.toLowerCase() === lowerTrimmed);
  if (isDuplicate) {
    return false;
  }

  categories.push(trimmed);
  saveData('categories', categories);
  return true;
}

/**
 * Delete a category from the in-memory list and persist the change to Storage.
 *
 * Before removing the category, checks whether any existing transaction
 * references it.  If one or more transactions use this category, deletion is
 * blocked and `false` is returned with an explanatory console warning (the UI
 * layer is responsible for surfacing the message to the user) (Req 7.5).
 *
 * @param {string} name  - The exact category name to remove (case-sensitive match)
 * @returns {boolean}  `true` if the category was removed, `false` if it is in use
 *                     or does not exist in the list
 */
function deleteCategory(name) {
  // Referential integrity check: block deletion if any transaction uses this category (Req 7.5)
  const isInUse = transactions.some((t) => t.category === name);
  if (isInUse) {
    console.warn(
      `[Category] Cannot delete "${name}" — it is referenced by one or more transactions.`
    );
    return false;
  }

  const originalLength = categories.length;
  categories = categories.filter((cat) => cat !== name);

  if (categories.length === originalLength) {
    // Category was not found in the list
    return false;
  }

  saveData('categories', categories);
  return true;
}

// ============================================================
// Calculation Module
// ============================================================

/**
 * In-memory string representing the month currently in view, in "YYYY-MM" format.
 * Initialised to the current month during initializeApp() (Task 14).
 * @type {string}
 */
let currentMonth = new Date().toISOString().slice(0, 7);

/**
 * Filter an array of transactions to only those whose `date` falls within the
 * given `monthKey` (a "YYYY-MM" string).
 *
 * Comparison is done by extracting the leading 7 characters ("YYYY-MM") of
 * each transaction's ISO 8601 `date` field (e.g. "2026-12-05" → "2026-12").
 * Transactions with a missing, non-string, or malformed `date` are excluded.
 *
 * @param {Array<{date: string}>} transactions - Full transaction list
 * @param {string} monthKey - Target month in "YYYY-MM" format
 * @returns {Array<{date: string}>} Transactions belonging to `monthKey`
 */
function filterTransactionsByMonth(transactions, monthKey) {
  return transactions.filter((t) => {
    if (!t || typeof t.date !== 'string') return false;
    return t.date.slice(0, 7) === monthKey;
  });
}

/**
 * Compute an aggregate financial summary for a given month.
 *
 * The function is a pure aggregation: it derives `totalExpenses`,
 * `transactionCount`, `categoryTotals`, `highestCategory`, and
 * `budgetUtilization` from the transactions that fall in `monthKey`.
 * It calls `getBudget(monthKey)` internally to obtain the monthly budget
 * value needed for the utilization calculation.
 *
 * Guard conditions (never produces NaN or undefined):
 *  - Empty filtered list → all numeric fields are 0, `highestCategory` is null.
 *  - Zero budget (not set for the month) → `budgetUtilization` is 0.
 *
 * @param {Array<{amount: number, category: string, date: string}>} transactions
 * @param {string} monthKey - "YYYY-MM"
 * @returns {{
 *   totalExpenses: number,
 *   transactionCount: number,
 *   categoryTotals: Object.<string, number>,
 *   highestCategory: string|null,
 *   budgetUtilization: number
 * }}
 */
function calculateMonthlySummary(transactions, monthKey) {
  const filtered = filterTransactionsByMonth(transactions, monthKey);

  if (filtered.length === 0) {
    return {
      totalExpenses: 0,
      transactionCount: 0,
      categoryTotals: {},
      highestCategory: null,
      budgetUtilization: 0,
    };
  }

  // --- totalExpenses & categoryTotals ---
  let totalExpenses = 0;
  const categoryTotals = {};

  for (const t of filtered) {
    const amount = typeof t.amount === 'number' && !isNaN(t.amount) ? t.amount : 0;
    totalExpenses += amount;

    const cat = typeof t.category === 'string' ? t.category : 'Uncategorized';
    categoryTotals[cat] = (categoryTotals[cat] ?? 0) + amount;
  }

  // --- highestCategory ---
  let highestCategory = null;
  let maxTotal = -Infinity;
  for (const [cat, total] of Object.entries(categoryTotals)) {
    if (total > maxTotal) {
      maxTotal = total;
      highestCategory = cat;
    }
  }

  // --- budgetUtilization ---
  const budget = getBudget(monthKey); // returns 0 if not set
  const budgetUtilization = budget > 0 ? (totalExpenses / budget) * 100 : 0;

  return {
    totalExpenses,
    transactionCount: filtered.length,
    categoryTotals,
    highestCategory,
    budgetUtilization,
  };
}

/**
 * Format a numeric amount as an IDR (Indonesian Rupiah) currency string.
 *
 * Uses the browser's built-in `Intl.NumberFormat` with the "id-ID" locale
 * and the "IDR" currency code, producing output such as "Rp 150.000".
 * The numeric `amount` value is stored untouched in Storage; this function
 * is applied only at the display layer (Req 12.1, 12.2).
 *
 * @param {number} amount
 * @returns {string}  Locale-formatted IDR string
 */
function formatCurrency(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

// ============================================================
// UI Module
// ============================================================

/**
 * Update all three financial overview cards, the month header, and trigger
 * re-renders of the transaction list and chart.
 *
 * DOM elements updated:
 *  - #current-month-display    — human-readable month string (e.g. "December 2026")
 *  - #display-total-budget     — formatted IDR budget amount
 *  - #display-total-expenses   — formatted IDR total expenses
 *  - #display-remaining-balance — formatted IDR remaining balance
 *  - #card-remaining-balance   — receives CSS class "card-warning" when expenses exceed budget
 *  - #utilization-warning      — shown/hidden based on ≥80% utilization threshold
 *  - #budget-prompt            — shown/hidden based on whether a budget has been set
 *
 * Requirements: 3.1, 3.2, 4.1, 4.2, 4.3, 4.4, 4.5, 6.4
 */
function updateDashboard() {
  // ---- Month header (Req 6.4) ----
  const monthDisplayEl = document.getElementById('current-month-display');
  if (monthDisplayEl) {
    // Parse "YYYY-MM" into a Date at the first day of the month.
    // Using UTC noon avoids any DST / timezone edge-cases.
    const [year, month] = currentMonth.split('-').map(Number);
    const monthDate = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
    monthDisplayEl.textContent = monthDate.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  // ---- Financial summary ----
  const summary = calculateMonthlySummary(transactions, currentMonth);
  const budget = getBudget(currentMonth);
  const remaining = budget - summary.totalExpenses;

  // Card 1 — Total Budget (Req 4.1)
  const displayBudgetEl = document.getElementById('display-total-budget');
  if (displayBudgetEl) {
    displayBudgetEl.textContent = formatCurrency(budget);
  }

  // Show "Set a budget" prompt when no budget is configured (Req 8.3)
  const budgetPromptEl = document.getElementById('budget-prompt');
  if (budgetPromptEl) {
    if (budget === 0) {
      budgetPromptEl.classList.remove('hidden');
    } else {
      budgetPromptEl.classList.add('hidden');
    }
  }

  // Card 2 — Total Expenses (Req 4.2)
  const displayExpensesEl = document.getElementById('display-total-expenses');
  if (displayExpensesEl) {
    displayExpensesEl.textContent = formatCurrency(summary.totalExpenses);
  }

  // Card 3 — Remaining Balance (Req 4.3)
  const displayRemainingEl = document.getElementById('display-remaining-balance');
  if (displayRemainingEl) {
    displayRemainingEl.textContent = formatCurrency(remaining);
  }

  // Warning: expenses exceed budget → apply visual warning to Remaining Balance card (Req 4.4)
  const remainingCardEl = document.getElementById('card-remaining-balance');
  if (remainingCardEl) {
    if (summary.totalExpenses > budget && budget > 0) {
      remainingCardEl.classList.add('card-warning');
    } else {
      remainingCardEl.classList.remove('card-warning');
    }
  }

  // Warning: ≥80% utilization → show utilization warning indicator (Req 4.5)
  const utilizationWarningEl = document.getElementById('utilization-warning');
  if (utilizationWarningEl) {
    if (budget > 0 && summary.budgetUtilization >= 80) {
      utilizationWarningEl.classList.remove('hidden');
    } else {
      utilizationWarningEl.classList.add('hidden');
    }
  }

  // ---- Monthly Summary section ----
  const summaryCountEl = document.getElementById('summary-transaction-count');
  if (summaryCountEl) {
    summaryCountEl.textContent = String(summary.transactionCount);
  }

  const summaryExpensesEl = document.getElementById('summary-total-expenses');
  if (summaryExpensesEl) {
    summaryExpensesEl.textContent = formatCurrency(summary.totalExpenses);
  }

  const summaryHighestEl = document.getElementById('summary-highest-category');
  if (summaryHighestEl) {
    summaryHighestEl.textContent = summary.highestCategory ?? '—';
  }

  const summaryUtilEl = document.getElementById('summary-utilization');
  if (summaryUtilEl) {
    summaryUtilEl.textContent = `${summary.budgetUtilization.toFixed(1)}%`;
  }

  const breakdownEl = document.getElementById('summary-category-breakdown');
  if (breakdownEl) {
    breakdownEl.textContent = ''; // clear safely without innerHTML
    for (const [cat, total] of Object.entries(summary.categoryTotals)) {
      const li = document.createElement('li');
      li.className = 'flex justify-between';

      const catSpan = document.createElement('span');
      catSpan.textContent = cat;

      const amtSpan = document.createElement('span');
      amtSpan.className = 'font-medium';
      amtSpan.textContent = formatCurrency(total);

      li.appendChild(catSpan);
      li.appendChild(amtSpan);
      breakdownEl.appendChild(li);
    }
  }

  const summaryEmptyEl = document.getElementById('summary-empty-state');
  if (summaryEmptyEl) {
    if (summary.transactionCount === 0) {
      summaryEmptyEl.classList.remove('hidden');
    } else {
      summaryEmptyEl.classList.add('hidden');
    }
  }

  // ---- Budget month label in budget section ----
  const budgetMonthLabelEl = document.getElementById('budget-month-label');
  if (budgetMonthLabelEl) {
    const [y, m] = currentMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
    budgetMonthLabelEl.textContent = d.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  // ---- Delegate to renderTransactions and renderChart ----
  renderTransactions();
  renderChart();
}

/**
 * Render the transaction list for the current month, optionally filtered by category.
 *
 * Behaviour:
 *  - Filters `transactions` to the current month (using `currentMonth`).
 *  - If `categoryFilter` is a non-empty string, further filters to that category.
 *  - Sorts the result by date descending (newest first).
 *  - Clears the `#transaction-list` container safely (textContent = '').
 *  - For each transaction, builds DOM nodes via `createElement` / `textContent`
 *    — never `innerHTML` with user data (Req 10.1, 10.3).
 *  - Displays: item name, IDR-formatted amount, category badge, date, delete button.
 *  - Shows `#transaction-empty-state` when the filtered list is empty (Req 3.3).
 *  - Delete buttons use event delegation on the list container (see below).
 *
 * @param {string|null} categoryFilter - Category to filter by, or null for all.
 *
 * Requirements: 3.1, 3.2, 3.3, 3.4, 4.6, 10.1, 10.3
 */
function renderTransactions(categoryFilter = null) {
  const listEl = document.getElementById('transaction-list');
  const emptyEl = document.getElementById('transaction-empty-state');

  if (!listEl) return;

  // ---- Filter: month, then optional category (Req 3.1, 3.2) ----
  let filtered = filterTransactionsByMonth(transactions, currentMonth);
  if (categoryFilter && typeof categoryFilter === 'string' && categoryFilter.trim() !== '') {
    filtered = filtered.filter((t) => t.category === categoryFilter);
  }

  // ---- Sort: newest first (Req 3.1) ----
  filtered = filtered.slice().sort((a, b) => {
    // ISO date strings sort lexicographically; descending = b before a.
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    return 0;
  });

  // ---- Clear existing rows safely ----
  listEl.textContent = '';

  // ---- Empty state (Req 3.3) ----
  if (filtered.length === 0) {
    if (emptyEl) {
      listEl.appendChild(emptyEl);
      emptyEl.classList.remove('hidden');
    }
    return;
  }

  // Hide the empty-state element when rows are rendered
  if (emptyEl) {
    emptyEl.classList.add('hidden');
  }

  // ---- Build transaction rows ----
  for (const t of filtered) {
    const row = document.createElement('div');
    row.className = 'transaction-row transaction-item flex items-center justify-between gap-2 rounded-lg p-3 shadow-sm';
    row.dataset.id = t.id; // used by event delegation

    // Left side: name + category badge + date
    const infoDiv = document.createElement('div');
    infoDiv.className = 'flex flex-col gap-0.5 min-w-0';

    const nameEl = document.createElement('p');
    nameEl.className = 'text-sm font-medium truncate';
    nameEl.textContent = t.name; // safe — textContent only (Req 10.1)

    const metaDiv = document.createElement('div');
    metaDiv.className = 'flex items-center gap-2';

    const categoryBadge = document.createElement('span');
    categoryBadge.className = 'category-badge text-xs px-2 py-0.5 rounded-full font-medium';
    categoryBadge.textContent = t.category; // safe — textContent only (Req 10.1)

    const dateEl = document.createElement('span');
    dateEl.className = 'text-xs opacity-60';
    // Display date in a locale-friendly format (e.g. "5 Dec 2026")
    const [dy, dm, dd] = t.date.split('-').map(Number);
    const displayDate = new Date(Date.UTC(dy, dm - 1, dd, 12, 0, 0));
    dateEl.textContent = displayDate.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

    metaDiv.appendChild(categoryBadge);
    metaDiv.appendChild(dateEl);

    infoDiv.appendChild(nameEl);
    infoDiv.appendChild(metaDiv);

    // Right side: amount + delete button
    const rightDiv = document.createElement('div');
    rightDiv.className = 'flex items-center gap-3 shrink-0';

    const amountEl = document.createElement('p');
    amountEl.className = 'text-sm font-semibold';
    amountEl.textContent = formatCurrency(t.amount); // safe — textContent only (Req 10.1)

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn btn-danger text-xs px-2 py-1 rounded focus:outline-none focus:ring-2';
    deleteBtn.dataset.id = t.id; // used by event delegation
    deleteBtn.setAttribute('aria-label', 'Delete transaction');
    deleteBtn.textContent = '🗑';

    rightDiv.appendChild(amountEl);
    rightDiv.appendChild(deleteBtn);

    row.appendChild(infoDiv);
    row.appendChild(rightDiv);
    listEl.appendChild(row);
  }
}

// ---- Event delegation for transaction list delete buttons (Req 10.1) ----
// A single listener on the container handles clicks on all current and future
// delete buttons, so we don't attach per-row listeners.
document.addEventListener('DOMContentLoaded', function attachTransactionListDelegation() {
  const listEl = document.getElementById('transaction-list');
  if (!listEl) return;

  listEl.addEventListener('click', function handleListClick(event) {
    // Walk up from the click target to find a delete button with a data-id.
    const btn = event.target.closest('[data-id].delete-btn');
    if (!btn) return;

    const id = btn.dataset.id;
    if (!id) return;

    deleteTransaction(id);
    updateDashboard();
  });
});

// ============================================================
// Chart Module
// ============================================================

/**
 * Holds the active Chart.js instance so it can be destroyed before
 * creating a new one and thereby avoid the "Canvas is already in use"
 * error that Chart.js throws when a canvas element is reused.
 * @type {Chart|null}
 */
let chartInstance = null;

/**
 * Distinct color palette used for doughnut chart segments.
 * Cycles through the array when there are more categories than colors.
 */
const CHART_COLORS = [
  '#6366f1', // indigo
  '#f59e0b', // amber
  '#10b981', // emerald
  '#ef4444', // red
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
  '#84cc16', // lime
];

/**
 * Render (or re-render) the spending doughnut chart for the current month.
 *
 * Behaviour:
 *  - Calls `calculateMonthlySummary(transactions, currentMonth)` to obtain
 *    per-category totals for the month currently in view.
 *  - If the month has no transactions, hides the chart canvas and shows an
 *    empty-state placeholder paragraph instead.
 *  - If transactions exist, ensures the canvas is visible, destroys any
 *    previous Chart.js instance stored in `chartInstance`, then creates a
 *    fresh doughnut `Chart` using the category names as labels, their totals
 *    as data, and the predefined `CHART_COLORS` palette.
 *  - Adjusts chart legend/label text color to match the current theme so the
 *    chart remains readable in both light and dark mode.
 *
 * DOM elements expected:
 *  - `#spending-chart`      — the <canvas> element Chart.js renders into
 *  - `#chart-empty-state`  — a placeholder element shown when there is no data
 *
 * Dependencies referenced by name (implemented in other tasks):
 *  - `calculateMonthlySummary(transactions, monthKey)` — Calculation Module
 *  - `currentMonth` — in-memory "YYYY-MM" string maintained by the UI module
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
function renderChart() {
  const canvas = document.getElementById('spending-chart');
  const emptyState = document.getElementById('chart-empty-state');

  // Guard: if the expected DOM elements are absent, bail out gracefully.
  if (!canvas) {
    console.warn('[Chart] #spending-chart element not found — skipping chart render.');
    return;
  }

  // Retrieve per-category totals for the current month.
  // `calculateMonthlySummary` and `currentMonth` are defined in other tasks;
  // they are referenced here by name and will be available at runtime.
  const summary = calculateMonthlySummary(transactions, currentMonth);
  const categoryTotals = summary.categoryTotals; // { [category]: number }

  const chartCategories = Object.keys(categoryTotals);
  const hasData = chartCategories.length > 0;

  if (!hasData) {
    // ---- Empty state: hide canvas, show placeholder ----
    canvas.style.display = 'none';
    if (emptyState) {
      emptyState.style.display = '';
    }

    // Destroy any lingering chart instance so it doesn't hold a reference
    // to a hidden canvas.
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    return;
  }

  // ---- Data present: show canvas, hide placeholder ----
  canvas.style.display = '';
  if (emptyState) {
    emptyState.style.display = 'none';
  }

  // Destroy the previous Chart.js instance to avoid the
  // "Canvas is already in use by Chart" error on re-renders.
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  // Determine theme-aware text/background colors.
  const isDark = document.documentElement.dataset.theme === 'dark';
  const labelColor = isDark ? '#f9fafb' : '#1f2937';
  const legendColor = isDark ? '#d1d5db' : '#374151';
  const tooltipBg = isDark ? '#374151' : '#ffffff';
  const tooltipText = isDark ? '#f9fafb' : '#111827';

  // Map categories to their corresponding palette colors (cycling if needed).
  const backgroundColors = chartCategories.map(
    (_, i) => CHART_COLORS[i % CHART_COLORS.length]
  );

  const data = chartCategories.map((cat) => categoryTotals[cat]);

  // Create the new Chart.js doughnut chart.
  try {
    chartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: chartCategories,
        datasets: [
          {
            data,
            backgroundColor: backgroundColors,
            borderWidth: 2,
            borderColor: isDark ? '#1f2937' : '#ffffff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: legendColor,
              padding: 16,
              font: { size: 13 },
            },
          },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: tooltipText,
            bodyColor: tooltipText,
            callbacks: {
              label: function (context) {
                // Display formatted IDR amount in the tooltip if available.
                const value = context.parsed;
                if (typeof formatCurrency === 'function') {
                  return ` ${context.label}: ${formatCurrency(value)}`;
                }
                return ` ${context.label}: ${value}`;
              },
            },
          },
        },
      },
    });
  } catch (err) {
    // Chart.js initialization failures are non-fatal (Requirement 10.4 spirit).
    console.error('[Chart] Failed to create Chart.js instance:', err.message);
    canvas.style.display = 'none';
    if (emptyState) {
      emptyState.style.display = '';
      if (!emptyState.textContent) {
        emptyState.textContent = 'Chart could not be rendered.';
      }
    }
    chartInstance = null;
  }
}

// ============================================================
// Theme Module
// ============================================================

/**
 * Toggle the application theme between "light" and "dark".
 *
 * Reads the current theme from `document.documentElement.dataset.theme`,
 * switches to the opposite value, writes it back to the dataset, and
 * immediately persists the new preference to Storage.
 *
 * Requirements: 9.1, 9.4
 */
function toggleTheme() {
  const currentTheme = document.documentElement.dataset.theme;
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = newTheme;
  saveData('theme', newTheme);
}

// ============================================================
// App entry point
// ============================================================

document.addEventListener('DOMContentLoaded', initializeApp);

function initializeApp() {
  // ---- Step 1: Load persisted state from Storage (Req 1.1) ----
  transactions = loadData('transactions', []);
  categories   = loadData('categories', DEFAULT_CATEGORIES);
  budgets      = loadData('budgets', {});
  const savedTheme = loadData('theme', 'light');

  // ---- Step 2: Apply saved theme before first render (Req 9.2, 9.3) ----
  document.documentElement.dataset.theme = savedTheme;

  // ---- Step 3: Set currentMonth to today's month in "YYYY-MM" (Req 6.2) ----
  currentMonth = new Date().toISOString().slice(0, 7);

  // ---- Step 4: Expense form submit — validate, add transaction, clear form (Req 2.1–2.8) ----
  const expenseForm    = document.getElementById('expense-form');
  const nameInput      = document.getElementById('input-expense-name');
  const amountInput    = document.getElementById('input-expense-amount');
  const categorySelect = document.getElementById('select-expense-category');
  const dateInput      = document.getElementById('input-expense-date');

  const errorName     = document.getElementById('error-expense-name');
  const errorAmount   = document.getElementById('error-expense-amount');
  const errorCategory = document.getElementById('error-expense-category');
  const errorDate     = document.getElementById('error-expense-date');

  if (expenseForm) {
    expenseForm.addEventListener('submit', function handleExpenseSubmit(event) {
      event.preventDefault();

      const formData = {
        name:     nameInput     ? nameInput.value     : '',
        amount:   amountInput   ? amountInput.value   : '',
        category: categorySelect ? categorySelect.value : '',
        date:     dateInput     ? dateInput.value     : '',
      };

      const { isValid, errors } = validateExpenseForm(formData);

      // Show or clear inline errors (Req 2.4–2.7)
      function setError(el, msg) {
        if (!el) return;
        if (msg) {
          el.textContent = msg;
          el.classList.remove('hidden');
        } else {
          el.textContent = '';
          el.classList.add('hidden');
        }
      }

      setError(errorName,     errors.name);
      setError(errorAmount,   errors.amount);
      setError(errorCategory, errors.category);
      setError(errorDate,     errors.date);

      if (!isValid) return;

      // Add the transaction (Req 2.1, 2.2)
      addTransaction(
        sanitizeInput(formData.name),
        Number(formData.amount),
        formData.category,
        formData.date
      );

      // Clear form fields and all error spans (Req 2.8)
      expenseForm.reset();
      setError(errorName,     '');
      setError(errorAmount,   '');
      setError(errorCategory, '');
      setError(errorDate,     '');

      updateDashboard();
    });
  }

  // ---- Step 5: Add category button (Req 7.1–7.3) ----
  const addCategoryBtn    = document.getElementById('btn-add-category');
  const newCategoryInput  = document.getElementById('input-new-category');
  const errorCategoryMgmt = document.getElementById('error-category');

  if (addCategoryBtn) {
    addCategoryBtn.addEventListener('click', function handleAddCategory() {
      const name = newCategoryInput ? sanitizeInput(newCategoryInput.value) : '';

      // Empty-name guard (Req 7.3)
      if (!name) {
        if (errorCategoryMgmt) {
          errorCategoryMgmt.textContent = 'Category name is required.';
          errorCategoryMgmt.classList.remove('hidden');
        }
        return;
      }

      const added = addCategory(name);

      if (!added) {
        // Duplicate category (Req 7.2)
        if (errorCategoryMgmt) {
          errorCategoryMgmt.textContent = 'Category already exists.';
          errorCategoryMgmt.classList.remove('hidden');
        }
      } else {
        // Success — clear error and input, then refresh category UI
        if (errorCategoryMgmt) {
          errorCategoryMgmt.textContent = '';
          errorCategoryMgmt.classList.add('hidden');
        }
        if (newCategoryInput) {
          newCategoryInput.value = '';
        }
        populateCategoryUI();
        updateDashboard();
      }
    });
  }

  // ---- Step 6: Category list — event delegation for delete buttons (Req 7.4, 7.5) ----
  const categoryListEl      = document.getElementById('category-list');
  const errorCategoryBlock  = document.getElementById('error-category'); // shared span

  if (categoryListEl) {
    categoryListEl.addEventListener('click', function handleCategoryListClick(event) {
      const btn = event.target.closest('[data-category].delete-category-btn');
      if (!btn) return;

      const name = btn.dataset.category;
      if (!name) return;

      const deleted = deleteCategory(name);

      if (!deleted) {
        // Category is in use — show blocking message (Req 7.5)
        if (errorCategoryBlock) {
          errorCategoryBlock.textContent = `"${name}" is used by existing transactions and cannot be deleted.`;
          errorCategoryBlock.classList.remove('hidden');
        }
      } else {
        // Clear blocking message on success (Req 7.4)
        if (errorCategoryBlock) {
          errorCategoryBlock.textContent = '';
          errorCategoryBlock.classList.add('hidden');
        }
        populateCategoryUI();
        updateDashboard();
      }
    });
  }

  // ---- Step 7: Budget update button (Req 8.1, 8.2) ----
  const updateBudgetBtn   = document.getElementById('btn-update-budget');
  const budgetAmountInput = document.getElementById('input-budget-amount');
  const errorBudgetEl     = document.getElementById('error-budget');

  if (updateBudgetBtn) {
    updateBudgetBtn.addEventListener('click', function handleUpdateBudget() {
      const rawValue = budgetAmountInput ? budgetAmountInput.value : '';
      const amount   = Number(rawValue);

      // updateBudget handles its own inline error on #error-budget (Req 8.2)
      const success = updateBudget(currentMonth, amount);

      if (success) {
        // Show the hidden span (error-budget) cleared state
        if (errorBudgetEl) {
          errorBudgetEl.classList.add('hidden');
        }
        if (budgetAmountInput) {
          budgetAmountInput.value = '';
        }
      } else {
        // updateBudget wrote the error text; just make it visible
        if (errorBudgetEl) {
          errorBudgetEl.classList.remove('hidden');
        }
      }
    });
  }

  // ---- Step 8: Month navigation (Req 6.2) ----
  const prevMonthBtn = document.getElementById('btn-prev-month');
  const nextMonthBtn = document.getElementById('btn-next-month');

  if (prevMonthBtn) {
    prevMonthBtn.addEventListener('click', function handlePrevMonth() {
      const [year, month] = currentMonth.split('-').map(Number);
      // Go to the previous month; handle January → December of prior year
      const prevDate = new Date(Date.UTC(year, month - 2, 1));
      currentMonth   = prevDate.toISOString().slice(0, 7);
      updateDashboard();
    });
  }

  if (nextMonthBtn) {
    nextMonthBtn.addEventListener('click', function handleNextMonth() {
      const [year, month] = currentMonth.split('-').map(Number);
      // Go to the next month; handle December → January of next year
      const nextDate = new Date(Date.UTC(year, month, 1));
      currentMonth   = nextDate.toISOString().slice(0, 7);
      updateDashboard();
    });
  }

  // ---- Step 9: Category filter dropdown (Req 3.2) ----
  const categoryFilterSelect = document.getElementById('select-category-filter');

  if (categoryFilterSelect) {
    categoryFilterSelect.addEventListener('change', function handleFilterChange() {
      renderTransactions(categoryFilterSelect.value || null);
    });
  }

  // ---- Step 10: Theme toggle (Req 9.1, 9.4) ----
  const themeToggleBtn = document.getElementById('btn-theme-toggle');

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', function handleThemeToggle() {
      toggleTheme();
      renderChart(); // re-apply theme-aware chart colors (Req 5.1)
    });
  }

  // ---- Step 11: Populate category selector and category delete list ----
  populateCategoryUI();

  // ---- Step 12: Initial dashboard render (Req 1.1, 4.1–4.3) ----
  updateDashboard();
}

/**
 * Populate all category-related UI controls from the in-memory `categories` array:
 *  - The expense form's category <select> (#select-expense-category)
 *  - The transaction filter <select> (#select-category-filter)
 *  - The category management delete list (#category-list)
 *
 * Uses textContent / DOM methods exclusively — never innerHTML with user data (Req 10.1).
 * Requirements: 7.6
 */
function populateCategoryUI() {
  // ---- Expense form category selector ----
  const categorySelect = document.getElementById('select-expense-category');
  if (categorySelect) {
    // Keep the placeholder option, replace the rest
    const placeholder = categorySelect.querySelector('option[value=""]');
    categorySelect.textContent = '';
    if (placeholder) {
      categorySelect.appendChild(placeholder);
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '— Select category —';
      categorySelect.appendChild(opt);
    }

    for (const cat of categories) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat; // safe — textContent (Req 10.1)
      categorySelect.appendChild(opt);
    }
  }

  // ---- Category filter dropdown ----
  const filterSelect = document.getElementById('select-category-filter');
  if (filterSelect) {
    const currentFilter = filterSelect.value; // preserve selection if possible
    const allOption = filterSelect.querySelector('option[value=""]');
    filterSelect.textContent = '';
    if (allOption) {
      filterSelect.appendChild(allOption);
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'All categories';
      filterSelect.appendChild(opt);
    }

    for (const cat of categories) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat; // safe — textContent (Req 10.1)
      filterSelect.appendChild(opt);
    }

    // Restore previous filter if the category still exists
    if (currentFilter && categories.includes(currentFilter)) {
      filterSelect.value = currentFilter;
    }
  }

  // ---- Category management delete list ----
  const categoryListEl = document.getElementById('category-list');
  if (categoryListEl) {
    categoryListEl.textContent = ''; // clear safely

    for (const cat of categories) {
      const li = document.createElement('li');
      li.className = 'flex items-center justify-between gap-2 rounded-lg p-2 overview-card shadow-sm';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'text-sm';
      nameSpan.textContent = cat; // safe — textContent (Req 10.1)

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'delete-category-btn btn-danger text-xs px-2 py-1 rounded focus:outline-none focus:ring-2';
      deleteBtn.dataset.category = cat; // used by event delegation
      deleteBtn.setAttribute('aria-label', `Delete category ${cat}`);
      deleteBtn.textContent = 'Delete';

      li.appendChild(nameSpan);
      li.appendChild(deleteBtn);
      categoryListEl.appendChild(li);
    }
  }
}
