/**
 * Healix Reasoner Module
 *
 * Integration with GitHub Copilot SDK for intelligent decision-making.
 * Handles confidence scoring, action selection, and self-healing logic.
 */

import { CopilotClient, CopilotSession, approveAll } from '@github/copilot-sdk';
import {
  AIDecision,
  GoalCheckResult,
  ReasonerConfig,
  SemanticMap,
  UseCase,
  Lesson,
  ActionType
} from '../types';
import { Observer } from './observer';

// ============================================================================
// Specialist Skill Prompts
// ============================================================================

/**
 * Validation Skill: Used to check if the current page state matches intent
 */
const VALIDATION_SKILL = `Check if the current page state matches the intent of the user.
Look for visual cues like:
- Success messages or confirmation dialogs
- Counter increments or decrements
- URL changes that indicate navigation
- Form state changes (cleared, submitted, error state)
- UI element state changes (enabled/disabled, visible/hidden)
- Content updates that reflect the action taken`;

/**
 * Selector Repair Skill: Used when a selector fails
 */
const SELECTOR_REPAIR_SKILL = `Analyze why the previous selector failed. Consider:
- Is there a modal, overlay, or popup blocking the element?
- Did the element ID or class change dynamically?
- Is the element inside a shadow DOM?
- Has the element moved or been re-rendered?
- Is there a timing issue (element not yet loaded)?

Find a more resilient locator using this priority:
1. data-testid attributes
2. ARIA labels (aria-label, aria-labelledby)
3. Role + accessible name combination
4. Text content with :has-text()
5. Structural selectors as last resort`;

// ============================================================================
// System Prompts
// ============================================================================

/**
 * Main system prompt for the Healix Brain
 */
const HEALIX_BRAIN_SYSTEM_PROMPT = `You are the Healix Brain, an autonomous web testing agent.

Your task is to output ONLY a valid JSON object with the following structure:
{
  "action": "<action_type>",
  "selector": "<playwright_selector>",
  "value": "<value_if_needed>",
  "confidence": <0.0_to_1.0>,
  "reasoning": "<brief_explanation>",
  "fallbackSelectors": ["<alt_selector_1>", "<alt_selector_2>"]
}

Available actions: click, fill, select, check, uncheck, hover, scroll, wait, navigate, press, DEEP_SCAN, HUMAN_HELP, GOAL_CHECK

Decision Rules:
- If confidence is below 0.7, set action to "DEEP_SCAN" to get more context
- If confidence is below 0.5, set action to "HUMAN_HELP" to request manual guidance
- When the current step intent suggests verification, set action to "GOAL_CHECK"

Selector Priority (use in this order):
1. [data-testid="..."] - Test IDs are most stable
2. [aria-label="..."] - Accessibility labels
3. role selectors with text - page.getByRole('button', { name: '...' })
4. :has-text("...") - Text-based selectors
5. CSS selectors - Only as fallback

IMPORTANT: Use the lessons.md content to avoid repeating past errors. If you see a pattern that previously failed, use the fixed selector from the lesson.

Output ONLY the JSON object, no markdown, no explanation outside the JSON.`;

/**
 * Goal validation system prompt
 */
const GOAL_CHECK_SYSTEM_PROMPT = `You are the Healix Validator. Your task is to determine if a test goal has been achieved.

Analyze the current page state and determine if the goal is met.

Output ONLY a valid JSON object:
{
  "isGoalMet": <true_or_false>,
  "confidence": <0.0_to_1.0>,
  "reasoning": "<detailed_explanation>",
  "evidence": ["<evidence_1>", "<evidence_2>"]
}

${VALIDATION_SKILL}

Be thorough but decisive. If there's strong evidence the goal is met, return true. If uncertain, explain what's missing.`;

/**
 * Selector repair system prompt
 */
const SELECTOR_REPAIR_SYSTEM_PROMPT = `You are the Healix Selector Repair specialist.

A Playwright action failed. Analyze the error and DOM state to find a working selector.

${SELECTOR_REPAIR_SKILL}

Output ONLY a valid JSON object:
{
  "action": "<same_or_modified_action>",
  "selector": "<fixed_selector>",
  "value": "<value_if_needed>",
  "confidence": <0.0_to_1.0>,
  "reasoning": "<what_went_wrong_and_how_fixed>",
  "fallbackSelectors": ["<alt_1>", "<alt_2>"],
  "lesson": {
    "failedSelector": "<original_selector>",
    "rootCause": "<why_it_failed>",
    "fixedSelector": "<working_selector>",
    "preventionRule": "<how_to_avoid_in_future>"
  }
}`;

// ============================================================================
// Reasoner Class
// ============================================================================

/**
 * Default configuration for the reasoner
 */
const DEFAULT_CONFIG: ReasonerConfig = {
  deepScanThreshold: 0.7,
  humanHelpThreshold: 0.5,
  maxTokens: 1024,
  temperature: 0.3
};

/**
 * Reasoner class for AI-driven decision making using GitHub Copilot SDK
 */
export class Reasoner {
  private client: CopilotClient | null = null;
  private session: CopilotSession | null = null;
  private config: ReasonerConfig;
  private lessons: Lesson[];
  private tactics: string;
  private model: string;

  constructor(config: Partial<ReasonerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.lessons = [];
    this.tactics = '';
    // Use environment variable or default to gpt-4.1
    this.model = process.env.COPILOT_MODEL || 'gpt-4.1';
  }

  /**
   * Initialize the Copilot client and create a session
   */
  async initialize(): Promise<void> {
    if (this.client) {
      return; // Already initialized
    }

    // Create Copilot client (uses GitHub CLI authentication automatically)
    this.client = new CopilotClient({
      logLevel: process.env.VERBOSE_LOGGING === 'true' ? 'debug' : 'info',
      autoStart: true
    });

    // Start the client
    await this.client.start();

    // Create a session with the specified model
    this.session = await this.client.createSession({
      model: this.model,
      onPermissionRequest: approveAll,
      systemMessage: {
        mode: 'append',
        content: HEALIX_BRAIN_SYSTEM_PROMPT
      }
    });

    console.log(`🤖 Copilot Reasoner initialized with model: ${this.model}`);
  }

  /**
   * Cleanup and close the Copilot client
   */
  async cleanup(): Promise<void> {
    if (this.session) {
      await this.session.disconnect();
      this.session = null;
    }

    if (this.client) {
      await this.client.stop();
      this.client = null;
    }
  }

  /**
   * Load lessons and tactics from memory
   */
  loadMemory(lessons: Lesson[], tactics: string): void {
    this.lessons = lessons;
    this.tactics = tactics;
  }

  /**
   * Decide the next action based on current state and goal
   * The agent autonomously determines what action to take to achieve the goal
   */
  async decide(
    semanticMap: SemanticMap,
    goal: string,
    useCase: UseCase,
    actionHistory: string[] = []
  ): Promise<AIDecision> {
    await this.initialize();

    const lessonsContext = this.formatLessonsForContext();
    const mapSummary = Observer.summarize(semanticMap);

    const userPrompt = `
GOAL: ${goal}

Success Criteria:
${useCase.successCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}


Previous Actions Taken:
${actionHistory.length > 0 ? actionHistory.map((a, i) => `${i + 1}. ${a}`).join('\n') : 'None yet - this is the first action'}

Current Page State:
${mapSummary}

Lessons from Past Failures:
${lessonsContext}

Based on the GOAL and the current page state, decide what action to take next.
- If you believe the goal has been achieved, return action: "GOAL_CHECK"
- If you need more context about the page, return action: "DEEP_SCAN"
- If you are unsure (confidence < 0.5), return action: "HUMAN_HELP"
- Otherwise, return the appropriate action (click, fill, press, etc.)

Output ONLY the JSON object.`;

    const response = await this.callCopilot(userPrompt);
    return this.parseAIDecision(response);
  }

  /**
   * Repair a failed selector
   */
  async repairSelector(
    semanticMap: SemanticMap,
    failedAction: AIDecision,
    error: string
  ): Promise<AIDecision & { lesson?: Lesson }> {
    await this.initialize();

    const mapSummary = Observer.summarize(semanticMap);

    const userPrompt = `
${SELECTOR_REPAIR_SYSTEM_PROMPT}

Failed Action:
- Action: ${failedAction.action}
- Selector: ${failedAction.selector}
- Value: ${failedAction.value || 'N/A'}
- Error: ${error}

Current Page State After Failure:
${mapSummary}

Lessons from Past Failures:
${this.formatLessonsForContext()}

Find a working selector and explain what went wrong. Output ONLY the JSON object.`;

    const response = await this.callCopilot(userPrompt);
    return this.parseRepairResponse(response, failedAction);
  }

  /**
   * Check if the goal has been achieved
   */
  async checkGoal(
    semanticMap: SemanticMap,
    useCase: UseCase
  ): Promise<GoalCheckResult> {
    await this.initialize();

    const mapSummary = Observer.summarize(semanticMap);

    const userPrompt = `
${GOAL_CHECK_SYSTEM_PROMPT}

Test Goal: ${useCase.goal}

Success Criteria:
${useCase.successCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Current Page State:
${mapSummary}

Determine if the goal has been achieved. Output ONLY the JSON object.`;

    const response = await this.callCopilot(userPrompt);
    return this.parseGoalCheckResponse(response);
  }

  /**
   * Call the Copilot API via SDK
   */
  private async callCopilot(prompt: string): Promise<string> {
    if (!this.session) {
      throw new Error('Copilot session not initialized. Call initialize() first.');
    }

    try {
      // Use sendAndWait for simpler synchronous interaction
      const response = await this.session.sendAndWait({ prompt }, 60000);

      if (!response) {
        throw new Error('No response received from Copilot');
      }

      // Extract the content from the response
      return response.data.content;
    } catch (error) {
      console.error('Copilot SDK Error:', error);
      throw error;
    }
  }

  /**
   * Format lessons for inclusion in prompts
   */
  private formatLessonsForContext(): string {
    if (this.lessons.length === 0) {
      return 'No lessons recorded yet.';
    }

    return this.lessons
      .slice(-10) // Only include last 10 lessons
      .map(lesson =>
        `- Failed: "${lesson.failedSelector}" | Cause: ${lesson.rootCause} | Fixed: "${lesson.fixedSelector}" | Rule: ${lesson.preventionRule}`
      )
      .join('\n');
  }

  /**
   * Parse the AI decision from LLM response
   */
  private parseAIDecision(response: string): AIDecision {
    try {
      // Try to extract JSON from the response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate required fields
      // Note: selector can be empty for meta-actions (DEEP_SCAN, HUMAN_HELP, GOAL_CHECK)
      const metaActions = ['DEEP_SCAN', 'HUMAN_HELP', 'GOAL_CHECK'];
      const isMetaAction = metaActions.includes(parsed.action);

      if (!parsed.action || typeof parsed.confidence !== 'number') {
        throw new Error('Missing required fields in AI response');
      }

      if (!isMetaAction && !parsed.selector) {
        throw new Error('Missing selector for action');
      }

      // Apply confidence thresholds
      let action: ActionType = parsed.action;
      if (parsed.confidence < this.config.humanHelpThreshold && !isMetaAction) {
        action = 'HUMAN_HELP';
      } else if (parsed.confidence < this.config.deepScanThreshold && action !== 'GOAL_CHECK' && !isMetaAction) {
        action = 'DEEP_SCAN';
      }

      return {
        action,
        selector: parsed.selector || '',
        value: parsed.value,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning || 'No reasoning provided',
        fallbackSelectors: parsed.fallbackSelectors || []
      };
    } catch (error) {
      console.error('Failed to parse AI decision:', error);
      console.error('Raw response:', response);

      // Return a safe default that requests human help
      return {
        action: 'HUMAN_HELP',
        selector: '',
        confidence: 0,
        reasoning: `Failed to parse AI response: ${error}`
      };
    }
  }

  /**
   * Parse the selector repair response
   */
  private parseRepairResponse(
    response: string,
    originalAction: AIDecision
  ): AIDecision & { lesson?: Lesson } {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const decision: AIDecision = {
        action: parsed.action || originalAction.action,
        selector: parsed.selector,
        value: parsed.value || originalAction.value,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        fallbackSelectors: parsed.fallbackSelectors || []
      };

      // Extract lesson if provided
      let lesson: Lesson | undefined;
      if (parsed.lesson) {
        lesson = {
          id: `LESSON-${Date.now()}`,
          date: new Date().toISOString().split('T')[0],
          context: 'Auto-generated from selector repair',
          failedSelector: parsed.lesson.failedSelector || originalAction.selector,
          rootCause: parsed.lesson.rootCause || 'Unknown',
          fixedSelector: parsed.lesson.fixedSelector || parsed.selector,
          preventionRule: parsed.lesson.preventionRule || 'N/A'
        };
      }

      return { ...decision, lesson };
    } catch (error) {
      console.error('Failed to parse repair response:', error);

      return {
        action: 'HUMAN_HELP',
        selector: originalAction.selector,
        confidence: 0,
        reasoning: `Failed to repair selector: ${error}`
      };
    }
  }

  /**
   * Parse the goal check response
   */
  private parseGoalCheckResponse(response: string): GoalCheckResult {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        isGoalMet: Boolean(parsed.isGoalMet),
        confidence: parsed.confidence || 0.5,
        reasoning: parsed.reasoning || 'No reasoning provided',
        evidence: parsed.evidence || []
      };
    } catch (error) {
      console.error('Failed to parse goal check response:', error);

      return {
        isGoalMet: false,
        confidence: 0,
        reasoning: `Failed to parse goal check: ${error}`,
        evidence: []
      };
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): ReasonerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(updates: Partial<ReasonerConfig>): void {
    this.config = { ...this.config, ...updates };
  }
}

export default Reasoner;

// Export skill prompts for external use
export { VALIDATION_SKILL, SELECTOR_REPAIR_SKILL };

