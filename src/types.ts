/**
 * Healix Type Definitions
 *
 * This file contains all TypeScript interfaces and types used throughout
 * the Healix autonomous testing agent.
 */

// ============================================================================
// DOM & Observer Types
// ============================================================================

/**
 * Represents an interactive element extracted from the DOM
 */
export interface DOMElement {
  /** Unique identifier for this element in the current scan */
  id: string;
  /** HTML tag name (e.g., 'button', 'a', 'input') */
  tagName: string;
  /** Element's role attribute or inferred role */
  role: string | null;
  /** Text content of the element */
  text: string;
  /** Placeholder text (for inputs) */
  placeholder: string | null;
  /** ARIA label if present */
  ariaLabel: string | null;
  /** Test ID if present */
  testId: string | null;
  /** Element ID attribute */
  elementId: string | null;
  /** CSS classes */
  classes: string[];
  /** Element's bounding box coordinates */
  coordinates: BoundingBox;
  /** Whether the element is currently visible */
  isVisible: boolean;
  /** Whether the element is enabled/not disabled */
  isEnabled: boolean;
  /** Input type (for input elements) */
  inputType: string | null;
  /** Href attribute (for links) */
  href: string | null;
  /** Generated CSS selector */
  selector: string;
  /** Nearby text badges/counters */
  nearbyBadges: TextBadge[];
}

/**
 * Bounding box coordinates for an element
 */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

/**
 * Text badge or counter near an interactive element
 */
export interface TextBadge {
  text: string;
  coordinates: BoundingBox;
  distanceFromParent: number;
}

/**
 * Complete semantic map of the page
 */
export interface SemanticMap {
  /** Page URL */
  url: string;
  /** Page title */
  title: string;
  /** Timestamp of scan */
  timestamp: number;
  /** All interactive elements */
  elements: DOMElement[];
  /** Page metadata */
  metadata: PageMetadata;
}

/**
 * Page metadata extracted during observation
 */
export interface PageMetadata {
  /** Main heading (h1) text */
  mainHeading: string | null;
  /** Page description from meta tags */
  description: string | null;
  /** Detected page type (login, search, form, etc.) */
  pageType: string | null;
  /** Any visible error messages */
  errorMessages: string[];
  /** Any visible success messages */
  successMessages: string[];
  /** Loading indicators present */
  hasLoadingIndicator: boolean;
}

// ============================================================================
// Reasoner & AI Types
// ============================================================================

/**
 * Actions the AI can request
 */
export type ActionType =
  | 'click'
  | 'fill'
  | 'select'
  | 'check'
  | 'uncheck'
  | 'hover'
  | 'scroll'
  | 'wait'
  | 'navigate'
  | 'press'
  | 'DEEP_SCAN'
  | 'HUMAN_HELP'
  | 'GOAL_CHECK';

/**
 * AI decision response
 */
export interface AIDecision {
  /** The action to perform */
  action: ActionType;
  /** CSS/Playwright selector for the target element */
  selector: string;
  /** Value for fill/select actions */
  value?: string;
  /** Confidence score (0.0 - 1.0) */
  confidence: number;
  /** AI's reasoning for this decision */
  reasoning: string;
  /** Alternative selectors if primary fails */
  fallbackSelectors?: string[];
}

/**
 * Goal validation result
 */
export interface GoalCheckResult {
  /** Whether the goal was achieved */
  isGoalMet: boolean;
  /** Confidence in the assessment (0.0 - 1.0) */
  confidence: number;
  /** Detailed reasoning */
  reasoning: string;
  /** Evidence supporting the conclusion */
  evidence: string[];
}

/**
 * Reasoner configuration
 */
export interface ReasonerConfig {
  /** Threshold below which DEEP_SCAN is requested */
  deepScanThreshold: number;
  /** Threshold below which HUMAN_HELP is requested */
  humanHelpThreshold: number;
  /** Maximum tokens for response */
  maxTokens: number;
  /** Temperature for AI responses */
  temperature: number;
}

// ============================================================================
// Executor Types
// ============================================================================

/**
 * Result of executing an action
 */
export interface ExecutionResult {
  /** Whether the action succeeded */
  success: boolean;
  /** The action that was attempted */
  action: AIDecision;
  /** Error message if failed */
  error?: string;
  /** Time taken to execute (ms) */
  duration: number;
  /** Screenshot path if captured */
  screenshotPath?: string;
}

/**
 * Human input response
 */
export interface HumanInput {
  /** The guidance provided by human */
  guidance: string;
  /** Override selector if provided */
  overrideSelector?: string;
  /** Override action if provided */
  overrideAction?: ActionType;
  /** Whether to skip this step */
  skip: boolean;
  /** Whether to abort the test */
  abort: boolean;
}

// ============================================================================
// Memory Types
// ============================================================================

/**
 * A lesson learned from a failure
 */
export interface Lesson {
  /** Unique lesson identifier */
  id: string;
  /** When the lesson was learned */
  date: string;
  /** Context/scenario description */
  context: string;
  /** The selector that failed */
  failedSelector: string;
  /** Why it failed */
  rootCause: string;
  /** The working selector */
  fixedSelector: string;
  /** Rule to prevent future failures */
  preventionRule: string;
}

/**
 * Memory state loaded at runtime
 */
export interface MemoryState {
  /** All lessons learned */
  lessons: Lesson[];
  /** Tactics content */
  tactics: string;
  /** Last updated timestamp */
  lastUpdated: number;
}

// ============================================================================
// Use Case Types
// ============================================================================

/**
 * Complete use case definition - Goal-driven approach
 * The agent autonomously determines the steps needed to achieve the goal
 */
export interface UseCase {
  /** Unique identifier */
  id: string;
  /** Human-readable name */
  name: string;
  /** Description of the scenario */
  description: string;
  /** The goal to achieve - agent figures out the steps autonomously */
  goal: string;
  /** Starting URL */
  startUrl: string;
  /** Criteria for success - how to verify the goal was achieved */
  successCriteria: string[];
}

/**
 * Use cases file structure
 */
export interface UseCasesFile {
  useCases: UseCase[];
  metadata: {
    version: string;
    lastUpdated: string;
    description: string;
  };
}

// ============================================================================
// Agent State Types
// ============================================================================

/**
 * Current state of the agent during execution
 */
export interface AgentState {
  /** Current use case being executed */
  useCase: UseCase;
  /** History of actions taken */
  actionHistory: string[];
  /** Current page semantic map */
  currentMap: SemanticMap | null;
  /** Number of retry attempts for current action */
  retryCount: number;
  /** Whether in self-healing mode */
  isSelfHealing: boolean;
  /** Accumulated lessons from this run */
  newLessons: Lesson[];
}

/**
 * Configuration for the autonomous agent
 */
export interface AgentConfig {
  /** Maximum steps before giving up */
  maxSteps: number;
  /** Maximum retries per step */
  maxRetries: number;
  /** Confidence thresholds */
  confidenceThresholds: {
    deepScan: number;
    humanHelp: number;
  };
  /** Whether to require human confirmation for all actions */
  alwaysConfirm: boolean;
  /** Verbose logging */
  verbose: boolean;
}

