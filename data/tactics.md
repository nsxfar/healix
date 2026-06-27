# Healix Tactics: Playwright Code Generation Best Practices

> This document contains best practices and tactics for generating reliable, maintainable Playwright code. The Healix agent references these tactics when deciding how to interact with web elements.

---

## 🎯 Selector Strategy (Priority Order)

### 1. Test IDs (Highest Priority)
```typescript
// BEST: Explicit test identifiers
page.getByTestId('submit-button')
page.locator('[data-testid="user-email"]')
```
**Why**: Test IDs are stable, not affected by styling changes, and clearly indicate testing intent.

### 2. ARIA Roles and Labels
```typescript
// GREAT: Accessibility-based selectors
page.getByRole('button', { name: 'Submit' })
page.getByRole('textbox', { name: 'Email address' })
page.getByLabel('Password')
```
**Why**: ARIA selectors are resilient and improve accessibility compliance.

### 3. Text Content
```typescript
// GOOD: Human-readable selectors
page.getByText('Sign in')
page.getByPlaceholder('Enter your email')
```
**Why**: Text selectors are readable and relatively stable.

### 4. CSS Selectors (Last Resort)
```typescript
// AVOID if possible: Brittle selectors
page.locator('.btn-primary')
page.locator('#submit')
```
**Why**: CSS classes and IDs often change with styling updates.

---

## ⏱️ Waiting Strategies

### Auto-Waiting (Preferred)
```typescript
// Playwright auto-waits for actionability
await page.click('button'); // Waits for visible, enabled, stable
```

### Explicit Waits (When Needed)
```typescript
// Wait for specific conditions
await page.waitForSelector('.results', { state: 'visible' });
await page.waitForLoadState('networkidle');
await page.waitForResponse(resp => resp.url().includes('/api/data'));
```

### Avoid Fixed Timeouts
```typescript
// ❌ BAD: Fixed sleep
await page.waitForTimeout(3000);

// ✅ GOOD: Condition-based wait
await page.waitForSelector('.loaded-content');
```

---

## 🔄 Interaction Patterns

### Form Filling
```typescript
// Fill form fields with clear intent
await page.getByLabel('Username').fill('testuser');
await page.getByLabel('Password').fill('password123');
await page.getByRole('button', { name: 'Login' }).click();
```

### Dropdown Selection
```typescript
// Native select
await page.selectOption('select#country', 'US');

// Custom dropdown
await page.click('.dropdown-trigger');
await page.click('.dropdown-item:has-text("United States")');
```

### Checkbox/Radio
```typescript
// Use check/uncheck for clarity
await page.getByLabel('Accept terms').check();
await page.getByLabel('Newsletter').uncheck();
```

---

## 🛡️ Error Handling Patterns

### Graceful Element Detection
```typescript
// Check if element exists before action
const button = page.getByRole('button', { name: 'Optional Action' });
if (await button.isVisible()) {
  await button.click();
}
```

### Retry with Different Selectors
```typescript
// Fallback selector chain
const selectors = [
  '[data-testid="submit"]',
  'button:has-text("Submit")',
  'input[type="submit"]'
];

for (const selector of selectors) {
  const element = page.locator(selector);
  if (await element.isVisible()) {
    await element.click();
    break;
  }
}
```

---

## 📸 Evidence Collection

### Screenshots
```typescript
// Capture evidence at key points
await page.screenshot({ path: 'before-action.png' });
await action();
await page.screenshot({ path: 'after-action.png' });
```

### Trace Recording
```typescript
// Start/stop tracing for detailed analysis
await context.tracing.start({ screenshots: true, snapshots: true });
// ... test actions ...
await context.tracing.stop({ path: 'trace.zip' });
```

---

## 🎭 Handling Dynamic Content

### SPA Navigation
```typescript
// Wait for SPA route changes
await Promise.all([
  page.waitForURL('**/dashboard'),
  page.click('a[href="/dashboard"]')
]);
```

### Infinite Scroll
```typescript
// Scroll to load more content
while (await page.locator('.load-more').isVisible()) {
  await page.locator('.load-more').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500); // Brief pause for content load
}
```

### Modals and Overlays
```typescript
// Handle blocking modals first
const modal = page.locator('.modal-overlay');
if (await modal.isVisible()) {
  await page.click('.modal-close');
  await modal.waitFor({ state: 'hidden' });
}
```

---

## 🔍 Debugging Tactics

### Pause for Inspection
```typescript
await page.pause(); // Opens Playwright Inspector
```

### Console Logging
```typescript
// Log page console messages
page.on('console', msg => console.log('PAGE LOG:', msg.text()));
```

### Network Monitoring
```typescript
// Monitor API calls
page.on('response', response => {
  if (response.url().includes('/api/')) {
    console.log('API:', response.status(), response.url());
  }
});
```

---

## 📋 Assertion Best Practices

### Soft Assertions
```typescript
// Continue test even if assertion fails
await expect.soft(page.locator('.warning')).not.toBeVisible();
```

### Polling Assertions
```typescript
// Retry assertion until timeout
await expect(page.locator('.counter')).toHaveText('5', { timeout: 10000 });
```

### Visual Assertions
```typescript
// Compare screenshots
await expect(page).toHaveScreenshot('expected-state.png');
```

---

## 🚀 Performance Tactics

### Parallel Actions
```typescript
// Execute independent actions in parallel
await Promise.all([
  page.fill('#field1', 'value1'),
  page.fill('#field2', 'value2'),
  page.fill('#field3', 'value3')
]);
```

### Block Unnecessary Resources
```typescript
// Speed up tests by blocking non-essential resources
await page.route('**/*.{png,jpg,jpeg,gif,svg}', route => route.abort());
await page.route('**/analytics/**', route => route.abort());
```

---

## Summary Checklist

- [ ] Use test IDs or ARIA selectors when available
- [ ] Let Playwright auto-wait; avoid fixed timeouts
- [ ] Handle modals and overlays before main actions
- [ ] Capture evidence at critical points
- [ ] Use meaningful assertion messages
- [ ] Implement fallback selectors for resilience
- [ ] Monitor network for API dependencies
- [ ] Keep selectors human-readable

