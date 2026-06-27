# Healix Lessons Learned

> This file serves as the persistent memory for the Healix agent. Each lesson represents a failure that was analyzed and corrected. The agent uses these lessons to avoid repeating mistakes.

---

## Lesson Format

Each lesson follows this structure:
- **ID**: Unique identifier (LESSON-XXX)
- **Date**: When the lesson was learned
- **Context**: The scenario and page state
- **Failed Selector**: What didn't work
- **Root Cause**: Why it failed
- **Fixed Selector**: What works instead
- **Prevention Rule**: How to avoid this in the future

---

## Lessons

### LESSON-001
- **Date**: 2026-03-23
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `button:has-text("Login")`
- **Root Cause**: Selector matched multiple elements, violating Playwright's strict mode.
- **Fixed Selector**: `#login-btn-header`
- **Prevention Rule**: Prefer unique IDs or data-testid attributes over text-based selectors when multiple elements share the same text.

### LESSON-002
- **Date**: 2026-04-15
- **Context**: Page: Data Analytics Platform | URL pattern: localhost/
- **Failed Selector**: `DEEP_SCAN needed for: click`
- **Root Cause**: Low confidence on initial scan, needed deeper DOM analysis
- **Fixed Selector**: `#login-btn-header`
- **Prevention Rule**: On localhost, use "#login-btn-header" for click action

### LESSON-003
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `button:has-text("Create Team")`
- **Root Cause**: A user selection dropdown was intercepting pointer events, preventing the click. The text-based selector also risked ambiguity.
- **Fixed Selector**: `[data-testid="create-team-submit-button"]`
- **Prevention Rule**: Always use data-testid selectors for critical actions and ensure overlays/dropdowns are closed before clicking.

### LESSON-004
- **Date**: 2026-04-15
- **Context**: Page: Data Analytics Platform | URL pattern: localhost/my-teams
- **Failed Selector**: `DEEP_SCAN needed for: click`
- **Root Cause**: Low confidence on initial scan, needed deeper DOM analysis
- **Fixed Selector**: `body`
- **Prevention Rule**: On localhost, use "body" for click action

### LESSON-005
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div:has-text("Ds Manager")`
- **Root Cause**: Selector matched multiple elements because the text 'Ds Manager' appeared in several divs, violating Playwright's strict mode.
- **Fixed Selector**: `[data-testid="user-container-aa33aa"]`
- **Prevention Rule**: Always use unique data-testid attributes for dropdown selections to avoid ambiguity and strict mode violations.

### LESSON-006
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div:has-text("Report Viewer")`
- **Root Cause**: Selector matched multiple elements because the text 'Report Viewer' appeared in several divs, violating Playwright's strict mode.
- **Fixed Selector**: `[data-testid="user-container-aa66aa"]`
- **Prevention Rule**: Always use unique data-testid attributes for dropdown selections to avoid ambiguity and strict mode violations.

### LESSON-007
- **Date**: 2026-04-15
- **Context**: Page: Data Analytics Platform | URL pattern: localhost/my-teams
- **Failed Selector**: `DEEP_SCAN needed for: fill`
- **Root Cause**: Low confidence on initial scan, needed deeper DOM analysis
- **Fixed Selector**: `[data-testid="create-team-name-input"]`
- **Prevention Rule**: On localhost, use "[data-testid="create-team-name-input"]" for fill action

### LESSON-008
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `[data-testid="user-container-aa33aa"]`
- **Root Cause**: Dropdown with owner options was not open, so the element was not present in the DOM.
- **Fixed Selector**: `div:has-text("Ds Manager")`
- **Prevention Rule**: Always ensure dropdowns are open before attempting to select an option. If a data-testid selector fails, fall back to a text-based selector after opening the dropdown.

### LESSON-009
- **Date**: 2026-04-15
- **Context**: Page: Data Analytics Platform | URL pattern: localhost/my-teams
- **Failed Selector**: `DEEP_SCAN needed for: click`
- **Root Cause**: Low confidence on initial scan, needed deeper DOM analysis
- **Fixed Selector**: `#rc_select_0`
- **Prevention Rule**: On localhost, use "#rc_select_0" for click action

### LESSON-010
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `[data-testid="user-container-aa33aa"]`
- **Root Cause**: The dropdown option was rendered inside a dynamically generated dropdown container, not directly in the DOM.
- **Fixed Selector**: `div.ant-select-dropdown div:has-text("Ds Manager")`
- **Prevention Rule**: When selecting dropdown options, always scope the selector to the visible dropdown container to avoid targeting detached or hidden elements.

### LESSON-011
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown input`
- **Root Cause**: The dropdown input was either not rendered yet or required a more specific attribute (aria-label) to be reliably targeted. Timing or focus issues may have prevented the input from being available.
- **Fixed Selector**: `div.ant-select-dropdown input[aria-label="Team Owner"]`
- **Prevention Rule**: Always use aria-label or data-testid for dropdown search inputs, and ensure the dropdown is open before filling.

### LESSON-012
- **Date**: 2026-04-15
- **Context**: Page: Data Analytics Platform | URL pattern: localhost/my-teams
- **Failed Selector**: `DEEP_SCAN needed for: fill`
- **Root Cause**: Low confidence on initial scan, needed deeper DOM analysis
- **Fixed Selector**: `#rc_select_0`
- **Prevention Rule**: On localhost, use "#rc_select_0" for fill action

### LESSON-013
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `a:has-text("Teams")`
- **Root Cause**: A modal overlay was present and intercepted pointer events, preventing the click.
- **Fixed Selector**: `body`
- **Prevention Rule**: Always check for and close modal overlays before attempting navigation or clicks on underlying elements.

### LESSON-014
- **Date**: 2026-04-15
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `a:has-text("Teams")`
- **Root Cause**: A modal overlay was present and intercepted pointer events, preventing the click. After closing the modal, the text-based selector may still be ambiguous or less reliable than a class-based selector.
- **Fixed Selector**: `a.selected-nav-item`
- **Prevention Rule**: After closing overlays, prefer unique class or data-testid selectors for navigation links to avoid ambiguity and pointer interception.

### LESSON-015
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown input`
- **Root Cause**: Selector was too specific to the dropdown container, which may not have been rendered or visible at the time of action.
- **Fixed Selector**: `input[aria-label="Team Owner"]`
- **Prevention Rule**: Prefer aria-label or data-testid selectors for dropdown search inputs, and avoid over-scoping to containers that may be transient.

### LESSON-016
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `#rc_select_0`
- **Root Cause**: A span element inside the combobox intercepts pointer events, preventing the click on the input.
- **Fixed Selector**: `.ant-select-selection-item`
- **Prevention Rule**: When a dropdown input is blocked by a selection display, click the selection item to clear or reopen the dropdown before interacting with the input.

### LESSON-017
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `.ant-select-selector`
- **Root Cause**: Selector matched both owner and delegate dropdowns, violating strict mode.
- **Fixed Selector**: `[data-testid='create-team-owner-select']`
- **Prevention Rule**: Always use unique data-testid attributes for dropdowns to avoid ambiguity and strict mode violations.

### LESSON-018
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown input[aria-label='Team Owner']`
- **Root Cause**: Selector was too specific to the dropdown container, which may not have been rendered or visible at the time of action.
- **Fixed Selector**: `input[aria-label='Team Owner']`
- **Prevention Rule**: Prefer aria-label or data-testid selectors for dropdown search inputs, and avoid over-scoping to containers that may be transient.

### LESSON-019
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown div:has-text('Ds Manager')`
- **Root Cause**: Selector was not unique and may have matched hidden or detached elements, causing strict mode violation or timing issues.
- **Fixed Selector**: `[data-testid='user-container-aa33aa']`
- **Prevention Rule**: Always use unique data-testid attributes for dropdown selections to avoid ambiguity and strict mode violations.

### LESSON-020
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown input`
- **Root Cause**: Selector was too generic and may have targeted a non-visible or non-existent input due to timing or rendering issues.
- **Fixed Selector**: `input[aria-label='Team Owner']`
- **Prevention Rule**: Prefer aria-label or data-testid selectors for dropdown search inputs, and ensure the dropdown is open before filling.

### LESSON-021
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div.ant-select-dropdown div:has-text('Report Viewer')`
- **Root Cause**: Selector matched multiple elements due to repeated or nested text, violating strict mode.
- **Fixed Selector**: `[data-testid='user-container-aa66aa']`
- **Prevention Rule**: Always use unique data-testid attributes for dropdown selections to avoid ambiguity and strict mode violations.

### LESSON-022
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `button:has-text('Login')`
- **Root Cause**: Selector matched multiple elements, violating strict mode due to duplicate visible 'Login' buttons.
- **Fixed Selector**: `#login-btn-header`
- **Prevention Rule**: Always use unique IDs or data-testid attributes when multiple elements share the same text.

### LESSON-023
- **Date**: 2026-04-16
- **Context**: Auto-generated from selector repair
- **Failed Selector**: `div:has-text('All Teams')`
- **Root Cause**: Selector matched multiple divs containing the text, not just the tab, causing strict mode violation.
- **Fixed Selector**: `div[role='tab']:has-text('All Teams')`
- **Prevention Rule**: When targeting tabs, always use role='tab' or data-testid to avoid ambiguous matches with generic text selectors.

---

## Statistics

- **Total Lessons**: 23
- **Last Updated**: 2026-04-16T07:45:55.305Z

---

## Usage Notes

The Healix agent reads this file before each test run to:
1. Avoid known selector patterns that fail
2. Apply prevention rules proactively
3. Use fixed selectors when encountering similar contexts

New lessons are automatically appended when the self-healing loop successfully recovers from a failure.