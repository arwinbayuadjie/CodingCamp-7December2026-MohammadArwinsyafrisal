# Requirements Document

## Introduction

A desktop-friendly and mobile-friendly personal expense and budget tracking web application that runs entirely in the browser without any backend, database, authentication, or paid external services. Users can record daily expenses, categorize spending, set monthly budgets, and review financial summaries. All data persists via the browser's LocalStorage API. The interface supports dark and light modes and is responsive on both mobile and desktop viewports.

## Glossary

- **App**: The personal expense and budget tracker web application running in the browser.
- **Transaction**: A single expense record with the shape `{ id, name, amount, category, date }`.
- **Category**: A string label used to group transactions (e.g., "Food", "Transport").
- **Monthly_Budget**: The numeric spending limit set by the user for a given calendar month, keyed as `"YYYY-MM"`.
- **Dashboard**: The primary view displaying the financial overview, expense form, transaction list, and chart.
- **Storage**: The browser's LocalStorage API used to persist all application data.
- **Chart**: A doughnut or pie chart rendered by Chart.js showing per-category spending for the selected month.
- **Summary**: The monthly summary view showing aggregate spending statistics and per-category breakdown.
- **Validator**: The input-validation logic that checks expense form fields before submission.
- **IDR**: Indonesian Rupiah — the currency used throughout the App for display and storage.

---

## Requirements

### Requirement 1: Data Persistence

**User Story:** As a user, I want my transactions, categories, and budget settings to survive a page refresh, so that I do not lose my financial data.

#### Acceptance Criteria

1. WHEN the App loads, THE App SHALL read all transactions, categories, and monthly budgets from Storage and restore the previous application state.
2. WHEN a transaction is added or deleted, THE App SHALL immediately write the updated transaction list to Storage.
3. WHEN a category is created or deleted, THE App SHALL immediately write the updated category list to Storage.
4. WHEN a monthly budget is set or updated, THE App SHALL immediately write the updated budget map to Storage.
5. IF Storage contains corrupted or unparseable data for any key, THEN THE App SHALL discard that key's data, initialize it to its default empty value, and continue loading without throwing an unhandled error.
6. THE App SHALL never overwrite a Storage key with an empty default when valid data already exists under that key.

---

### Requirement 2: Transaction Management

**User Story:** As a user, I want to add and delete expense entries, so that I can maintain an accurate record of my spending.

#### Acceptance Criteria

1. WHEN the user submits the expense form with a non-empty item name, a positive numeric amount, a valid category, and a valid date, THE App SHALL create a Transaction with a unique ID and append it to the transaction list.
2. WHEN a Transaction is created, THE App SHALL assign it a unique string ID that is not shared by any existing Transaction in Storage.
3. WHEN the user deletes a Transaction, THE App SHALL remove that Transaction from the list and from Storage.
4. IF the user submits the expense form with an empty item name, THEN THE Validator SHALL display an inline error and prevent submission.
5. IF the user submits the expense form with an amount that is not a positive number, THEN THE Validator SHALL display an inline error and prevent submission.
6. IF the user submits the expense form with no category selected, THEN THE Validator SHALL display an inline error and prevent submission.
7. IF the user submits the expense form with no date selected, THEN THE Validator SHALL display an inline error and prevent submission.
8. WHEN the expense form is successfully submitted, THE App SHALL clear all form fields and reset validation error messages.

---

### Requirement 3: Transaction History Display

**User Story:** As a user, I want to browse my expense history, so that I can review what I have spent.

#### Acceptance Criteria

1. THE App SHALL display the transaction list sorted by date with the newest transactions first.
2. WHEN the user selects a category filter, THE App SHALL display only the transactions whose category matches the selected filter for the currently selected month.
3. WHEN the transaction list for the selected month and filter is empty, THE App SHALL display a non-error empty-state message in place of the list.
4. THE App SHALL display each transaction's item name, amount formatted in IDR, category, and date.

---

### Requirement 4: Financial Overview Cards

**User Story:** As a user, I want to see my total budget, total expenses, and remaining balance at a glance, so that I can quickly assess my financial position for the month.

#### Acceptance Criteria

1. THE App SHALL display a Total Monthly Budget card showing the Monthly_Budget for the currently selected month, formatted in IDR.
2. THE App SHALL display a Total Expenses card showing the sum of all transaction amounts for the currently selected month, formatted in IDR.
3. THE App SHALL display a Remaining Balance card showing the Monthly_Budget for the currently selected month minus the total expenses for that month, formatted in IDR.
4. WHEN the total expenses for the selected month exceed the Monthly_Budget, THE App SHALL apply a visual warning style to the Remaining Balance card.
5. WHEN the total expenses for the selected month reach or exceed 80% of the Monthly_Budget, THE App SHALL apply a visual warning indicator to the budget utilization display.
6. WHEN any transaction is added or deleted, THE App SHALL recalculate and re-render all three financial overview cards without requiring a page reload.

---

### Requirement 5: Spending Visualization

**User Story:** As a user, I want to see a chart of my spending by category, so that I can understand where my money goes.

#### Acceptance Criteria

1. THE Chart SHALL render as a doughnut or pie chart using Chart.js, grouping transaction amounts by category for the currently selected month.
2. WHEN a transaction is added or deleted, THE Chart SHALL update automatically to reflect the new category totals without requiring a page reload.
3. WHEN there are no transactions for the selected month, THE Chart SHALL display a placeholder or empty-state message instead of rendering an empty chart.
4. THE Chart SHALL assign a distinct color to each category so that categories are visually distinguishable.

---

### Requirement 6: Monthly Summary

**User Story:** As a user, I want to view a monthly summary with per-category breakdowns and key statistics, so that I can review my spending patterns over time.

#### Acceptance Criteria

1. THE Summary SHALL display the total expenses, per-category spending totals, transaction count, highest-spending category, and budget utilization percentage for the selected month.
2. WHEN the user navigates to a previous or next month, THE App SHALL update the Dashboard and Summary to reflect transactions and budget for that month.
3. WHEN no transactions exist for the selected month, THE Summary SHALL display zero values and a suitable empty-state message rather than undefined or NaN values.
4. THE App SHALL display the currently selected month in a human-readable format (e.g., "December 2026") in the Dashboard header.

---

### Requirement 7: Custom Category Management

**User Story:** As a user, I want to create and delete custom spending categories, so that I can organize my expenses in a way that fits my lifestyle.

#### Acceptance Criteria

1. WHEN the user submits a non-empty, unique category name, THE App SHALL add the new Category to the category list and persist it to Storage.
2. IF the user submits a category name that already exists (case-insensitive), THEN THE App SHALL display an error message and not add a duplicate.
3. IF the user submits an empty category name, THEN THE App SHALL display an inline error and prevent submission.
4. WHEN the user requests to delete a Category that has no associated transactions in Storage, THE App SHALL remove the Category and persist the updated list.
5. IF the user requests to delete a Category that has one or more associated transactions, THEN THE App SHALL block the deletion and display an explanatory message.
6. THE App SHALL make all current categories available as options in the expense form's category selector.

---

### Requirement 8: Budget Management

**User Story:** As a user, I want to set and update a monthly budget, so that I can control my spending for each month.

#### Acceptance Criteria

1. WHEN the user submits a positive numeric value as the Monthly_Budget for the selected month, THE App SHALL store it under the key `"YYYY-MM"` and immediately update all budget-dependent displays.
2. IF the user submits a non-positive or non-numeric value as the Monthly_Budget, THEN THE Validator SHALL display an inline error and prevent the update.
3. WHEN no Monthly_Budget has been set for the selected month, THE App SHALL treat the budget as zero and display a prompt inviting the user to set a budget.
4. WHEN the Monthly_Budget is updated for the selected month, THE App SHALL recalculate the Remaining Balance and utilization percentage without requiring a page reload.

---

### Requirement 9: Dark and Light Mode

**User Story:** As a user, I want to toggle between dark and light themes, so that I can use the app comfortably in different lighting conditions.

#### Acceptance Criteria

1. WHEN the user activates the theme toggle, THE App SHALL switch between dark mode and light mode.
2. WHEN the App loads, THE App SHALL restore the previously saved theme preference from Storage.
3. IF no theme preference exists in Storage, THEN THE App SHALL apply the light mode theme by default.
4. THE App SHALL persist the selected theme preference to Storage immediately after each toggle.

---

### Requirement 10: Input Sanitization and Security

**User Story:** As a developer, I want all user inputs to be safely handled, so that the application is not vulnerable to injection or script-execution attacks.

#### Acceptance Criteria

1. THE App SHALL use `textContent` or safe DOM manipulation methods exclusively when rendering user-supplied data; THE App SHALL never use `innerHTML` with unsanitized user input.
2. THE App SHALL never call `eval()` or `Function()` with user-supplied strings.
3. WHEN inserting user-supplied text into the DOM, THE App SHALL treat the value as plain text and not interpret it as HTML or JavaScript.
4. IF a Storage read or write operation throws an exception, THEN THE App SHALL catch the exception, log a descriptive message to the console, and continue operating with the in-memory data state.

---

### Requirement 11: Responsive Mobile-Friendly Layout

**User Story:** As a user, I want the app to work well on my phone as well as on a desktop browser, so that I can track expenses wherever I am.

#### Acceptance Criteria

1. THE App SHALL apply a mobile-first CSS layout that is fully usable on viewports as narrow as 320px.
2. THE App SHALL adapt its layout for larger viewports (768px and above) so that content uses available horizontal space effectively.
3. THE App SHALL use Tailwind CSS loaded from a CDN for all utility styling without requiring a build step.
4. THE App SHALL be fully operational when opened by loading `index.html` directly in a browser without a local server.

---

### Requirement 12: Currency Formatting

**User Story:** As a user, I want all monetary amounts displayed in Indonesian Rupiah format, so that the values are easy to read.

#### Acceptance Criteria

1. THE App SHALL format all displayed monetary amounts using IDR notation (e.g., "Rp 150.000" or equivalent locale-aware format).
2. THE App SHALL store transaction amounts as numeric values in Storage and apply formatting only at the display layer.
3. FOR ALL numeric amounts stored and subsequently retrieved from Storage, THE App SHALL produce the same formatted IDR string on display as it would have produced immediately after entry (round-trip display consistency).
