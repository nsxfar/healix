/**
 * Healix Observer Module
 *
 * Responsible for distilling the DOM into a semantic map containing only
 * interactive elements and relevant text badges. Uses coordinates for
 * proximity analysis to associate badges with their parent elements.
 */

import { Page } from '@playwright/test';
import {
  DOMElement,
  SemanticMap,
  BoundingBox,
  TextBadge,
  PageMetadata
} from '../types';

/**
 * Maximum distance (in pixels) to consider a badge as "nearby" an element
 */
const BADGE_PROXIMITY_THRESHOLD = 50;

/**
 * Maximum text length to consider as a badge (counters, short labels)
 */
const MAX_BADGE_TEXT_LENGTH = 10;

/**
 * Selectors for interactive elements to observe
 */
const INTERACTIVE_SELECTORS = [
  'button',
  'a',
  'input',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  'select',
  'textarea',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
  '.ant-select-dropdown',
  '.ant-select-item',
  '.ant-dropdown-menu',
  '.ant-dropdown-menu-item',
  '.ant-picker-dropdown',
  '.ant-cascader-menu-item',
  '.ant-tree-select-dropdown',
  '.ant-modal',
  '.ant-modal-footer button',
  '.ant-popover',
  '.ant-tooltip',
  '.ant-message',
  '.ant-notification',
  '.ant-table-row',
  '.ant-table-cell',
  '.ant-table-selection-column',
  '.ant-switch',
  '.ant-slider-handle',
  '.ant-form-item-explain-error'
];

/**
 * Observer class for extracting semantic information from web pages
 */
export class Observer {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Performs a full DOM scan and returns a semantic map
   */
  async scan(): Promise<SemanticMap> {
    const url = this.page.url();
    const title = await this.page.title();
    const timestamp = Date.now();

    // Extract all interactive elements
    const elements = await this.extractInteractiveElements();

    // Extract text badges (counters, short labels)
    const badges = await this.extractTextBadges();

    // Associate badges with nearby elements using proximity analysis
    const elementsWithBadges = this.associateBadges(elements, badges);

    // Extract page metadata
    const metadata = await this.extractPageMetadata();

    return {
      url,
      title,
      timestamp,
      elements: elementsWithBadges,
      metadata
    };
  }

  /**
   * Performs a deep scan with more detailed element information
   * Used when regular scan doesn't provide enough context
   */
  async deepScan(): Promise<SemanticMap> {
    // First do a regular scan
    const baseMap = await this.scan();

    // Enhance with additional context
    const enhancedElements = await Promise.all(
      baseMap.elements.map(async (el) => {
        // Get computed styles for visibility analysis
        const isReallyVisible = await this.checkRealVisibility(el.selector);

        // Get parent context
        const parentContext = await this.getParentContext(el.selector);

        return {
          ...el,
          isVisible: isReallyVisible,
          parentContext
        };
      })
    );

    return {
      ...baseMap,
      elements: enhancedElements as DOMElement[]
    };
  }

  /**
   * Extracts all interactive elements from the page
   */
  private async extractInteractiveElements(): Promise<DOMElement[]> {
    const selector = INTERACTIVE_SELECTORS.join(', ');

    const elements = await this.page.evaluate((sel) => {
      const results: any[] = [];
      const seenElements = new Set<Element>();

      document.querySelectorAll(sel).forEach((el, index) => {
        // Skip duplicates
        if (seenElements.has(el)) return;
        seenElements.add(el);

        const htmlEl = el as HTMLElement;
        const rect = htmlEl.getBoundingClientRect();

        // Skip invisible or zero-size elements
        if (rect.width === 0 || rect.height === 0) return;

        // Get computed style
        const style = window.getComputedStyle(htmlEl);
        if (style.display === 'none' || style.visibility === 'hidden') return;

        // Extract element info
        const tagName = htmlEl.tagName.toLowerCase();
        const inputEl = htmlEl as HTMLInputElement;

        results.push({
          id: `el-${index}`,
          tagName,
          role: htmlEl.getAttribute('role'),
          text: htmlEl.innerText?.trim().substring(0, 100) || '',
          placeholder: inputEl.placeholder || null,
          ariaLabel: htmlEl.getAttribute('aria-label'),
          testId: htmlEl.getAttribute('data-testid') || htmlEl.getAttribute('data-test-id'),
          elementId: htmlEl.id || null,
          classes: Array.from(htmlEl.classList),
          coordinates: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            centerX: rect.x + rect.width / 2,
            centerY: rect.y + rect.height / 2
          },
          isVisible: rect.top < window.innerHeight && rect.bottom > 0,
          isEnabled: !htmlEl.hasAttribute('disabled') && style.pointerEvents !== 'none',
          inputType: inputEl.type || null,
          href: (htmlEl as HTMLAnchorElement).href || null
        });
      });
      console.log('Extract Interactive Elements:', results)
      return results;
    }, selector);

    // Generate selectors for each element
    return elements.map((el) => ({
      ...el,
      selector: this.generateSelector(el),
      nearbyBadges: []
    }));
  }

  /**
   * Extracts text badges (counters, short labels) from the page
   */
  private async extractTextBadges(): Promise<TextBadge[]> {
    return await this.page.evaluate((maxLength) => {
      const badges: any[] = [];

      // Find elements with short text that might be badges/counters
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: (node) => {
            const text = node.textContent?.trim() || '';
            // Accept short text nodes that look like counters/badges
            if (text.length > 0 && text.length <= maxLength) {
              // Check if it's a number or short label
              if (/^\d+$/.test(text) || /^[A-Z]{1,5}$/.test(text) || text.includes('+')) {
                return NodeFilter.FILTER_ACCEPT;
              }
            }
            return NodeFilter.FILTER_SKIP;
          }
        }
      );

      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent) continue;

        const rect = parent.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        badges.push({
          text: node.textContent?.trim() || '',
          coordinates: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            centerX: rect.x + rect.width / 2,
            centerY: rect.y + rect.height / 2
          },
          distanceFromParent: 0
        });
      }

      return badges;
    }, MAX_BADGE_TEXT_LENGTH);
  }

  /**
   * Associates badges with nearby interactive elements using coordinate proximity
   */
  private associateBadges(elements: DOMElement[], badges: TextBadge[]): DOMElement[] {
    return elements.map((element) => {
      const nearbyBadges = badges
        .map((badge) => {
          // Calculate distance between element center and badge center
          const distance = Math.sqrt(
            Math.pow(element.coordinates.centerX - badge.coordinates.centerX, 2) +
            Math.pow(element.coordinates.centerY - badge.coordinates.centerY, 2)
          );
          return { ...badge, distanceFromParent: distance };
        })
        .filter((badge) => badge.distanceFromParent <= BADGE_PROXIMITY_THRESHOLD)
        .sort((a, b) => a.distanceFromParent - b.distanceFromParent);

      return { ...element, nearbyBadges };
    });
  }

  /**
   * Extracts page-level metadata
   */
  private async extractPageMetadata(): Promise<PageMetadata> {
    return await this.page.evaluate(() => {
      // Get main heading
      const h1 = document.querySelector('h1');
      const mainHeading = h1?.innerText?.trim() || null;

      // Get meta description
      const metaDesc = document.querySelector('meta[name="description"]');
      const description = metaDesc?.getAttribute('content') || null;

      // Detect page type based on common patterns
      let pageType: string | null = null;
      if (document.querySelector('form[action*="login"]') ||
          document.querySelector('input[type="password"]')) {
        pageType = 'login';
      } else if (document.querySelector('input[type="search"]') ||
                 document.querySelector('[role="search"]')) {
        pageType = 'search';
      } else if (document.querySelector('form')) {
        pageType = 'form';
      }

      // Find error messages
      const errorSelectors = [
        '.error', '.error-message', '[role="alert"]',
        '.alert-danger', '.alert-error', '.invalid-feedback',
          '.pf-m-error'
      ];
      const errorMessages = Array.from(
        document.querySelectorAll(errorSelectors.join(', '))
      )
        .map((el) => (el as HTMLElement).innerText?.trim())
        .filter((text) => text && text.length > 0);

      // Find success messages
      const successSelectors = [
        '.success', '.success-message', '.alert-success',
        '[role="status"]'
      ];
      const successMessages = Array.from(
        document.querySelectorAll(successSelectors.join(', '))
      )
        .map((el) => (el as HTMLElement).innerText?.trim())
        .filter((text) => text && text.length > 0);

      // Check for loading indicators
      const loadingSelectors = [
        '.loading', '.spinner', '[aria-busy="true"]',
        '.loader', '[role="progressbar"]'
      ];
      const hasLoadingIndicator = document.querySelector(
        loadingSelectors.join(', ')
      ) !== null;

      return {
        mainHeading,
        description,
        pageType,
        errorMessages,
        successMessages,
        hasLoadingIndicator
      };
    });
  }

  /**
   * Generates the best possible selector for an element
   */
  private generateSelector(el: Partial<DOMElement>): string {
    // Priority 1: Test ID
    if (el.testId) {
      return `[data-testid="${el.testId}"]`;
    }

    // Priority 2: Element ID (if not dynamic-looking)
    if (el.elementId && !this.isDynamicId(el.elementId)) {
      return `#${el.elementId}`;
    }

    // Priority 3: ARIA label
    if (el.ariaLabel) {
      return `[aria-label="${el.ariaLabel}"]`;
    }

    // Priority 4: Role + text
    if (el.role && el.text) {
      return `[role="${el.role}"]:has-text("${el.text.substring(0, 30)}")`;
    }

    // Priority 5: Tag + text
    if (el.text && el.text.length > 0 && el.text.length < 50) {
      return `${el.tagName}:has-text("${el.text}")`;
    }

    // Priority 6: Placeholder
    if (el.placeholder) {
      return `${el.tagName}[placeholder="${el.placeholder}"]`;
    }

    // Priority 7: Input type
    if (el.inputType && el.tagName === 'input') {
      return `input[type="${el.inputType}"]`;
    }

    // Fallback: Tag + classes
    if (el.classes && el.classes.length > 0) {
      return `${el.tagName}.${el.classes.slice(0, 2).join('.')}`;
    }

    return el.tagName || '*';
  }

  /**
   * Checks if an ID looks dynamically generated
   */
  private isDynamicId(id: string): boolean {
    // IDs with numbers that look like hashes or random strings
    return /[a-f0-9]{8,}|_\d{10,}|\-[a-z0-9]{6,}$/i.test(id);
  }

  /**
   * Checks real visibility accounting for overlays
   */
  private async checkRealVisibility(selector: string): Promise<boolean> {
    try {
      const element = this.page.locator(selector).first();
      const isVisible = await element.isVisible();

      if (!isVisible) return false;

      // Check if element is covered by another element
      const box = await element.boundingBox();
      if (!box) return false;

      const isCovered = await this.page.evaluate(
        ({ x, y }) => {
          const topElement = document.elementFromPoint(x, y);
          return topElement !== null;
        },
        { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      );

      return !isCovered;
    } catch {
      return false;
    }
  }

  /**
   * Gets parent context for an element
   */
  private async getParentContext(selector: string): Promise<string> {
    try {
      return await this.page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el || !el.parentElement) return '';

        const parent = el.parentElement;
        const tagName = parent.tagName.toLowerCase();
        const classes = parent.className;
        const role = parent.getAttribute('role');

        return `${tagName}${classes ? '.' + classes.split(' ').join('.') : ''}${role ? '[role=' + role + ']' : ''}`;
      }, selector);
    } catch {
      return '';
    }
  }

  /**
   * Creates a concise summary of the semantic map for the LLM
   */
  static summarize(map: SemanticMap): string {
    const lines: string[] = [
      `Page: ${map.title} (${map.url})`,
      `Type: ${map.metadata.pageType || 'unknown'}`,
      ''
    ];

    if (map.metadata.mainHeading) {
      lines.push(`Heading: ${map.metadata.mainHeading}`);
    }

    if (map.metadata.errorMessages.length > 0) {
      lines.push(`Errors: ${map.metadata.errorMessages.join('; ')}`);
    }

    if (map.metadata.successMessages.length > 0) {
      lines.push(`Success: ${map.metadata.successMessages.join('; ')}`);
    }

    lines.push('', 'Interactive Elements:');

    map.elements.forEach((el, i) => {
      const badgeText = el.nearbyBadges.length > 0
        ? ` [badges: ${el.nearbyBadges.map(b => b.text).join(', ')}]`
        : '';

      lines.push(
        `  ${i + 1}. [${el.tagName}] ${el.text || el.placeholder || el.ariaLabel || el.selector}${badgeText}`
      );
    });

    return lines.join('\n');
  }
}

export default Observer;

