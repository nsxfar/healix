/**
 * Healix Executor Module
 *
 * Responsible for executing actions on the page with:
 * - Human-in-the-loop CLI prompts for high-risk actions
 * - Error handling and retry logic
 * - Screenshot capture for evidence
 */

import { Page } from '@playwright/test';
import * as readline from 'readline';
import {
  AIDecision,
  ExecutionResult,
  HumanInput,
  SemanticMap,
  ActionType
} from '../types';
import { Observer } from './observer';

/**
 * Actions considered high-risk that may trigger human confirmation
 */
const HIGH_RISK_ACTIONS: ActionType[] = ['fill', 'click', 'select', 'navigate'];

/**
 * Executor class for running AI-decided actions on web pages
 */
export class Executor {
  private page: Page;
  private observer: Observer;
  private humanInLoopMode: 'always' | 'on-low-confidence' | 'never';
  private confidenceThreshold: number;

  constructor(
    page: Page,
    options: {
      humanInLoopMode?: 'always' | 'on-low-confidence' | 'never';
      confidenceThreshold?: number;
    } = {}
  ) {
    this.page = page;
    this.observer = new Observer(page);
    this.humanInLoopMode = options.humanInLoopMode || 'on-low-confidence';
    this.confidenceThreshold = options.confidenceThreshold || 0.7;
  }

  /**
   * Execute an AI decision with optional human confirmation
   */
  async execute(decision: AIDecision): Promise<ExecutionResult> {
    const startTime = Date.now();

    try {
      // Check if human confirmation is needed
      if (this.needsHumanConfirmation(decision)) {
        const humanInput = await this.requestHumanInput(decision);

        if (humanInput.abort) {
          return {
            success: false,
            action: decision,
            error: 'Aborted by human',
            duration: Date.now() - startTime
          };
        }

        if (humanInput.skip) {
          return {
            success: true,
            action: decision,
            duration: Date.now() - startTime
          };
        }

        // Apply human overrides
        if (humanInput.overrideSelector) {
          decision = { ...decision, selector: humanInput.overrideSelector };
        }
        if (humanInput.overrideAction) {
          decision = { ...decision, action: humanInput.overrideAction };
        }
      }

      // Execute the action
      await this.performAction(decision);

      return {
        success: true,
        action: decision,
        duration: Date.now() - startTime
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      // Try fallback selectors if available
      if (decision.fallbackSelectors && decision.fallbackSelectors.length > 0) {
        for (const fallbackSelector of decision.fallbackSelectors) {
          try {
            const fallbackDecision = { ...decision, selector: fallbackSelector };
            await this.performAction(fallbackDecision);

            return {
              success: true,
              action: fallbackDecision,
              duration: Date.now() - startTime
            };
          } catch {
            // Continue to next fallback
            continue;
          }
        }
      }

      return {
        success: false,
        action: decision,
        error: errorMessage,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Perform the actual Playwright action
   */
  private async performAction(decision: AIDecision): Promise<void> {
    const { action, selector, value } = decision;

    // Get the locator
    const locator = this.page.locator(selector);

    switch (action) {
      case 'click':
        await locator.click({ timeout: 500 });
        break;

      case 'fill':
        if (!value) throw new Error('Fill action requires a value');
        await locator.fill(value, { timeout: 500 });
        break;

      case 'select':
        if (!value) throw new Error('Select action requires a value');
        await locator.selectOption(value, { timeout: 500 });
        break;

      case 'check':
        await locator.check({ timeout: 500 });
        break;

      case 'uncheck':
        await locator.uncheck({ timeout: 500 });
        break;

      case 'hover':
        await locator.hover({ timeout: 500 });
        break;

      case 'scroll':
        await locator.scrollIntoViewIfNeeded({ timeout: 500 });
        break;

      case 'wait':
        await locator.waitFor({ state: 'visible', timeout: 500 });
        break;

      case 'navigate':
        if (!value) throw new Error('Navigate action requires a URL');
        await this.page.goto(value, { waitUntil: 'domcontentloaded' });
        break;

      case 'press':
        if (!value) throw new Error('Press action requires a key');
        await locator.press(value, { timeout: 500 });
        break;

      case 'DEEP_SCAN':
      case 'HUMAN_HELP':
      case 'GOAL_CHECK':
        // These are meta-actions handled by the orchestrator
        break;

      default:
        throw new Error(`Unknown action type: ${action}`);
    }

    // Small delay to let the page settle after action
    await this.page.waitForTimeout(500);
  }

  /**
   * Check if human confirmation is needed for this action
   */
  private needsHumanConfirmation(decision: AIDecision): boolean {
    if (this.humanInLoopMode === 'never') {
      return false;
    }

    if (this.humanInLoopMode === 'always') {
      return HIGH_RISK_ACTIONS.includes(decision.action);
    }

    // 'on-low-confidence' mode
    return (
      decision.confidence < this.confidenceThreshold &&
      HIGH_RISK_ACTIONS.includes(decision.action)
    );
  }

  /**
   * Request input from a human via CLI
   */
  async requestHumanInput(decision: AIDecision): Promise<HumanInput> {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      console.log('\n' + '='.repeat(60));
      console.log('🤖 HEALIX HUMAN-IN-THE-LOOP REQUEST');
      console.log('='.repeat(60));
      console.log(`\n📋 Proposed Action: ${decision.action}`);
      console.log(`🎯 Target Selector: ${decision.selector}`);
      if (decision.value) {
        console.log(`📝 Value: ${decision.value}`);
      }
      console.log(`🔮 Confidence: ${(decision.confidence * 100).toFixed(1)}%`);
      console.log(`💭 Reasoning: ${decision.reasoning}`);
      console.log('\n' + '-'.repeat(60));
      console.log('Options:');
      console.log('  [Enter]  - Approve and continue');
      console.log('  [s]      - Skip this action');
      console.log('  [a]      - Abort the test');
      console.log('  [o]      - Override with custom selector');
      console.log('  [g]      - Provide guidance');
      console.log('-'.repeat(60));

      rl.question('\nYour choice: ', async (answer) => {
        const choice = answer.trim().toLowerCase();

        switch (choice) {
          case '':
            rl.close();
            resolve({ guidance: '', skip: false, abort: false });
            break;

          case 's':
            rl.close();
            resolve({ guidance: 'Skipped by human', skip: true, abort: false });
            break;

          case 'a':
            rl.close();
            resolve({ guidance: 'Aborted by human', skip: false, abort: true });
            break;

          case 'o':
            rl.question('Enter new selector: ', (newSelector) => {
              rl.close();
              resolve({
                guidance: 'Selector overridden by human',
                overrideSelector: newSelector.trim(),
                skip: false,
                abort: false
              });
            });
            break;

          case 'g':
            rl.question('Enter your guidance: ', (guidance) => {
              rl.close();
              resolve({
                guidance: guidance.trim(),
                skip: false,
                abort: false
              });
            });
            break;

          default:
            console.log('Invalid choice, proceeding with action...');
            rl.close();
            resolve({ guidance: '', skip: false, abort: false });
        }
      });
    });
  }

  /**
   * Request human help when AI is confused
   */
  async requestHumanHelp(context: {
    currentMap: SemanticMap;
    intent: string;
    previousAttempts: string[];
  }): Promise<HumanInput> {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      console.log('\n' + '='.repeat(60));
      console.log('🆘 HEALIX NEEDS YOUR HELP');
      console.log('='.repeat(60));
      console.log(`\n📎 Current Intent: ${context.intent}`);
      console.log(`🌐 Page: ${context.currentMap.url}`);
      console.log(`📑 Title: ${context.currentMap.title}`);

      if (context.previousAttempts.length > 0) {
        console.log('\n❌ Previous Failed Attempts:');
        context.previousAttempts.forEach((attempt, i) => {
          console.log(`   ${i + 1}. ${attempt}`);
        });
      }

      console.log('\n📋 Available Elements:');
      context.currentMap.elements.slice(0, 10).forEach((el, i) => {
        console.log(
          `   ${i + 1}. [${el.tagName}] ${el.text || el.ariaLabel || el.selector}`
        );
      });

      console.log('\n' + '-'.repeat(60));
      console.log('Please provide guidance on what to do next:');
      console.log('  - Enter a selector to click/interact with');
      console.log('  - Type "skip" to skip this step');
      console.log('  - Type "abort" to stop the test');
      console.log('-'.repeat(60));

      rl.question('\nYour input: ', (answer) => {
        rl.close();
        const input = answer.trim().toLowerCase();

        if (input === 'skip') {
          resolve({ guidance: 'Skipped by human', skip: true, abort: false });
        } else if (input === 'abort') {
          resolve({ guidance: 'Aborted by human', skip: false, abort: true });
        } else {
          resolve({
            guidance: answer.trim(),
            overrideSelector: answer.trim(),
            skip: false,
            abort: false
          });
        }
      });
    });
  }

  /**
   * Take a screenshot for evidence
   */
  async captureScreenshot(name: string): Promise<string> {
    const timestamp = Date.now();
    const path = `test-results/screenshots/${name}-${timestamp}.png`;

    await this.page.screenshot({ path, fullPage: false });

    return path;
  }

  /**
   * Wait for page to be stable (no pending network requests)
   */
  async waitForStability(): Promise<void> {
    try {
      await this.page.waitForLoadState('networkidle', { timeout: 5000 });
    } catch {
      // Timeout is acceptable, page might have continuous requests
    }
  }

  /**
   * Get the current page
   */
  getPage(): Page {
    return this.page;
  }
}

export default Executor;

