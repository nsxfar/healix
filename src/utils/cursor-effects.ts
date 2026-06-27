/**
 * Cursor Effects Module
 *
 * Injects CSS and JavaScript to visualize cursor movements and clicks
 * during test execution for better video debugging.
 */

import { Page } from '@playwright/test';

/**
 * CSS for cursor visualization
 */
const CURSOR_STYLES = `
  /* Custom cursor that's always visible */
  * {
    cursor: none !important;
  }

  #healix-cursor {
    position: fixed;
    width: 20px;
    height: 20px;
    border: 2px solid #ff0000;
    border-radius: 50%;
    background: rgba(255, 0, 0, 0.3);
    pointer-events: none;
    z-index: 999999;
    transform: translate(-50%, -50%);
    transition: transform 0.05s ease-out;
  }

  #healix-cursor.clicking {
    transform: translate(-50%, -50%) scale(0.7);
    background: rgba(255, 0, 0, 0.7);
    border-color: #ff0000;
  }

  /* Click ripple effect */
  .healix-click-ripple {
    position: fixed;
    width: 40px;
    height: 40px;
    border: 3px solid #ff0000;
    border-radius: 50%;
    pointer-events: none;
    z-index: 999998;
    transform: translate(-50%, -50%);
    animation: healix-ripple 0.6s ease-out forwards;
  }

  @keyframes healix-ripple {
    0% {
      width: 20px;
      height: 20px;
      opacity: 1;
      border-width: 3px;
    }
    100% {
      width: 80px;
      height: 80px;
      opacity: 0;
      border-width: 1px;
    }
  }
`;

/**
 * JavaScript to track cursor and show click effects
 */
const CURSOR_SCRIPT = `
  (function() {
    // Create cursor element
    if (document.getElementById('healix-cursor')) return;

    const cursor = document.createElement('div');
    cursor.id = 'healix-cursor';
    document.body.appendChild(cursor);

    // Track mouse movement
    document.addEventListener('mousemove', (e) => {
      cursor.style.left = e.clientX + 'px';
      cursor.style.top = e.clientY + 'px';
    });

    // Show click effect
    document.addEventListener('mousedown', (e) => {
      cursor.classList.add('clicking');

      // Create ripple
      const ripple = document.createElement('div');
      ripple.className = 'healix-click-ripple';
      ripple.style.left = e.clientX + 'px';
      ripple.style.top = e.clientY + 'px';
      document.body.appendChild(ripple);

      // Remove ripple after animation
      setTimeout(() => ripple.remove(), 600);
    });

    document.addEventListener('mouseup', () => {
      cursor.classList.remove('clicking');
    });

    console.log('🎯 Healix cursor effects enabled');
  })();
`;

/**
 * Inject cursor visualization into a page
 */
export async function injectCursorEffects(page: Page): Promise<void> {
  // Add styles
  await page.addStyleTag({ content: CURSOR_STYLES });

  // Add cursor tracking script
  await page.addScriptTag({ content: CURSOR_SCRIPT });
}

/**
 * Setup cursor effects to be injected on every page navigation
 */
export async function setupCursorEffects(page: Page): Promise<void> {
  // Inject on current page
  await injectCursorEffects(page);

  // Re-inject after each navigation
  page.on('load', async () => {
    try {
      await injectCursorEffects(page);
    } catch (e) {
      // Ignore errors on pages where we can't inject
    }
  });
}

export default { injectCursorEffects, setupCursorEffects };

