/**
 * Healix Autonomous Test Specification
 *
 * Goal-driven autonomous testing agent that figures out the steps itself.
 * Uses test.step() extensively for detailed reporting and evidence collection.
 */

import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { Observer, Reasoner, Executor, Memory } from '../src/agent';
import { UseCase, UseCasesFile, Lesson } from '../src/types';
import { setupCursorEffects } from '../src/utils/cursor-effects';

// Load environment variables
dotenv.config();

// ============================================================================
// Configuration
// ============================================================================

/** Maximum actions the agent can take before giving up */
const MAX_ACTIONS = 100;

/** Maximum retries for a single failed action */
const MAX_RETRIES_PER_ACTION = 3;

/** Confidence thresholds */
const CONFIDENCE_DEEP_SCAN = 0.7;
const CONFIDENCE_HUMAN_HELP = 0.5;

// ============================================================================
// Test Data Loading
// ============================================================================

function loadUseCases(): UseCase[] {
  const useCasesPath = path.join(process.cwd(), 'data', 'use-cases.json');
  const content = fs.readFileSync(useCasesPath, 'utf-8');
  const data: UseCasesFile = JSON.parse(content);
  return data.useCases;
}

// ============================================================================
// Autonomous Agent Test Suite
// ============================================================================

test.describe('Healix Autonomous Agent', () => {
  const useCases = loadUseCases();

  for (const useCase of useCases) {
    test(`${useCase.name}`, async ({ page }) => {
      // Initialize agent components
      const observer = new Observer(page);
      const reasoner = new Reasoner({
        deepScanThreshold: CONFIDENCE_DEEP_SCAN,
        humanHelpThreshold: CONFIDENCE_HUMAN_HELP
      });
      const executor = new Executor(page, {
        humanInLoopMode: (process.env.HUMAN_IN_LOOP_MODE as 'always' | 'on-low-confidence' | 'never') || 'never',
        confidenceThreshold: CONFIDENCE_HUMAN_HELP
      });
      const memory = new Memory();

      // Track state
      const newLessons: Lesson[] = [];
      const actionHistory: string[] = [];

      // Load memory into reasoner
      await test.step('Initialize Agent Memory', async () => {
        const memoryState = await memory.load();
        reasoner.loadMemory(memoryState.lessons, memoryState.tactics);
        console.log(`📚 Loaded ${memoryState.lessons.length} lessons into memory`);
      });

      // Navigate to start URL
      await test.step(`Navigate to ${useCase.startUrl}`, async () => {
        await page.goto(useCase.startUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);

        // Setup cursor visualization for video debugging
        await setupCursorEffects(page);

        console.log(`🌐 Navigated to ${useCase.startUrl}`);
      });

      // Autonomous goal-driven loop
      let actionCount = 0;
      let goalAchieved = false;
      let retryCount = 0;
      let lastDeepScanContext: { url: string; pageTitle: string; goal: string } | null = null;

      console.log('\n' + '='.repeat(60));
      console.log(`🎯 GOAL: ${useCase.goal}`);
      console.log('='.repeat(60) + '\n');

      while (actionCount < MAX_ACTIONS && !goalAchieved) {
        actionCount++;

        // Observe current page state
        let currentMap = await test.step(`[${actionCount}] Observe Page`, async () => {
          const map = await observer.scan();
          console.log(`\n📍 Page: ${map.title}`);
          console.log(`   URL: ${map.url}`);
          console.log(`   Elements: ${map.elements.length} interactive`);
          return map;
        });

        // AI decides what to do next based on the GOAL
        const decision = await test.step(`[${actionCount}] AI Reasoning`, async () => {
          const decision = await reasoner.decide(
            currentMap,
            useCase.goal,
            useCase,
            actionHistory
          );

          console.log(`\n🤖 AI Decision:`);
          console.log(`   Action: ${decision.action}`);
          console.log(`   Selector: ${decision.selector}`);
          if (decision.value) console.log(`   Value: ${decision.value}`);
          console.log(`   Confidence: ${(decision.confidence * 100).toFixed(1)}%`);
          console.log(`   Reasoning: ${decision.reasoning}`);

          return decision;
        });

        // Handle meta-actions
        if (decision.action === 'DEEP_SCAN') {
          await test.step(`[${actionCount}] Deep Scan`, async () => {
            console.log('🔍 Performing deep scan...');
            currentMap = await observer.deepScan();
            // Remember context for potential lesson learning
            lastDeepScanContext = {
              url: currentMap.url,
              pageTitle: currentMap.title,
              goal: useCase.goal
            };
          });
          continue;
        }

        if (decision.action === 'HUMAN_HELP') {
          // Skip human help if mode is 'never'
          if (process.env.HUMAN_IN_LOOP_MODE === 'never') {
            console.log('⚠️ AI requested human help but HUMAN_IN_LOOP_MODE=never, continuing...');
            actionHistory.push('HUMAN_HELP requested but skipped (mode=never)');
            continue;
          }

          await test.step(`[${actionCount}] Human Help Requested`, async () => {
            const humanInput = await executor.requestHumanHelp({
              currentMap,
              intent: useCase.goal,
              previousAttempts: actionHistory.slice(-5)
            });

            if (humanInput.abort) throw new Error('Test aborted by human');
            if (humanInput.overrideSelector) {
              decision.selector = humanInput.overrideSelector;
              decision.action = 'click';
            }
          });
          continue;
        }

        if (decision.action === 'GOAL_CHECK') {
          const goalCheck = await test.step(`[${actionCount}] Goal Verification`, async () => {
            return await reasoner.checkGoal(currentMap, useCase);
          });

          if (goalCheck.isGoalMet) {
            console.log(`\n✅ Goal achieved! ${goalCheck.reasoning}`);
            goalAchieved = true;
            break;
          } else {
            console.log(`\n⏳ Goal not yet achieved: ${goalCheck.reasoning}`);
            actionHistory.push(`GOAL_CHECK - Not achieved: ${goalCheck.reasoning}`);
            continue;
          }
        }

        // Execute the action
        const result = await test.step(
          `[${actionCount}] Execute: ${decision.action} on "${decision.selector}" (${(decision.confidence * 100).toFixed(0)}%)`,
          async () => await executor.execute(decision)
        );

        actionHistory.push(
          `${decision.action} on "${decision.selector}" - ${result.success ? 'SUCCESS' : 'FAILED: ' + result.error}`
        );

        if (result.success) {
          console.log(`✅ Action succeeded`);
          retryCount = 0;

          // Learn from successful action after DEEP_SCAN
          if (lastDeepScanContext) {
            const successLesson: Omit<Lesson, 'id'> = {
              date: new Date().toISOString().split('T')[0],
              context: `Page: ${lastDeepScanContext.pageTitle} | URL pattern: ${new URL(lastDeepScanContext.url).hostname}${new URL(lastDeepScanContext.url).pathname.split('/').slice(0, 2).join('/')}`,
              failedSelector: `DEEP_SCAN needed for: ${decision.action}`,
              rootCause: `Low confidence on initial scan, needed deeper DOM analysis`,
              fixedSelector: decision.selector,
              preventionRule: `On ${new URL(lastDeepScanContext.url).hostname}, use "${decision.selector}" for ${decision.action} action`
            };

            const savedLesson = memory.addLesson(successLesson);
            if (savedLesson) {
              console.log(`📝 Learned from DEEP_SCAN: ${savedLesson.preventionRule}`);
              await memory.save();
              reasoner.loadMemory(memory.getLessons(), memory.getTactics());
            }
            lastDeepScanContext = null; // Reset after learning
          }
        } else {
          console.log(`❌ Action failed: ${result.error}`);
          retryCount++;

          if (retryCount <= MAX_RETRIES_PER_ACTION) {
            await test.step(`[${actionCount}] Self-Healing Attempt ${retryCount}`, async () => {
              console.log('🔧 Attempting self-healing...');

              const newMap = await observer.scan();
              const repairedDecision = await reasoner.repairSelector(
                newMap,
                decision,
                result.error || 'Unknown error'
              );

              console.log(`🔧 Repair suggestion: ${repairedDecision.selector}`);

              const repairResult = await executor.execute(repairedDecision);

              // Always create and save a lesson when self-healing is attempted
              const lesson: Lesson = repairedDecision.lesson || {
                id: `LESSON-${Date.now()}`,
                date: new Date().toISOString().split('T')[0],
                context: `Self-healing attempt for: ${useCase.goal}`,
                failedSelector: decision.selector,
                rootCause: result.error || 'Unknown error',
                fixedSelector: repairedDecision.selector,
                preventionRule: repairResult.success
                  ? `Use "${repairedDecision.selector}" instead of "${decision.selector}"`
                  : `Selector "${decision.selector}" failed, repair also failed`
              };

              // Add lesson (memory handles duplicate prevention)
              const savedLesson = memory.addLesson(lesson);
              if (savedLesson) {
                newLessons.push(savedLesson);
                console.log(`📝 Lesson learned: ${lesson.rootCause}`);
                await memory.save();
                // Reload memory into reasoner so new lesson is immediately available
                reasoner.loadMemory(memory.getLessons(), memory.getTactics());
                console.log(`💾 Lesson saved and loaded into reasoner`);
              }

              if (repairResult.success) {
                console.log(`✅ Self-healing succeeded!`);
                actionHistory.push(`SELF-HEAL: ${repairedDecision.selector} - SUCCESS`);
                retryCount = 0;
              } else {
                console.log(`❌ Self-healing failed: ${repairResult.error}`);
                actionHistory.push(`SELF-HEAL: ${repairedDecision.selector} - FAILED`);
              }
            });
          }
        }

        await page.waitForTimeout(500);
      }

      // Final goal check
      const finalResult = await test.step('Final Goal Check', async () => {
        if (goalAchieved) {
          return { isGoalMet: true, confidence: 1, reasoning: 'Goal achieved during execution', evidence: [] };
        }

        const finalMap = await observer.scan();
        const goalCheck = await reasoner.checkGoal(finalMap, useCase);

        console.log('\n' + '='.repeat(60));
        console.log('🎯 FINAL GOAL CHECK');
        console.log('='.repeat(60));
        console.log(`Goal Met: ${goalCheck.isGoalMet}`);
        console.log(`Confidence: ${(goalCheck.confidence * 100).toFixed(1)}%`);
        console.log(`Reasoning: ${goalCheck.reasoning}`);
        console.log('='.repeat(60) + '\n');

        return goalCheck;
      });

      // Save lessons
      await test.step('Save Lessons Learned', async () => {
        if (newLessons.length > 0) {
          for (const lesson of newLessons) memory.addLesson(lesson);
          await memory.save();
          console.log(`💾 Saved ${newLessons.length} new lessons`);
        }
      });

      // Cleanup
      await test.step('Cleanup', async () => {
        await reasoner.cleanup();
      });

      // Assert
      expect(finalResult.isGoalMet, `Goal not achieved: ${finalResult.reasoning}`).toBe(true);
    });
  }
});


