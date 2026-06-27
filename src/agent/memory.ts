/**
 * Healix Memory Module
 *
 * CRUD operations for the lessons.md file - the agent's persistent memory.
 * Lessons represent failures that were analyzed and corrected, helping
 * the agent avoid repeating mistakes.
 */

import * as fs from 'fs';
import * as path from 'path';
import { Lesson, MemoryState } from '../types';

/**
 * Default paths for memory files
 */
const DEFAULT_LESSONS_PATH = path.join(process.cwd(), 'data', 'lessons.md');
const DEFAULT_TACTICS_PATH = path.join(process.cwd(), 'data', 'tactics.md');

/**
 * Memory class for managing persistent agent learning
 */
export class Memory {
  private lessonsPath: string;
  private tacticsPath: string;
  private lessons: Lesson[];
  private tactics: string;
  private isDirty: boolean;

  constructor(
    lessonsPath: string = DEFAULT_LESSONS_PATH,
    tacticsPath: string = DEFAULT_TACTICS_PATH
  ) {
    this.lessonsPath = lessonsPath;
    this.tacticsPath = tacticsPath;
    this.lessons = [];
    this.tactics = '';
    this.isDirty = false;
  }

  /**
   * Load all memory from files
   */
  async load(): Promise<MemoryState> {
    // Load lessons
    this.lessons = await this.loadLessons();

    // Load tactics
    this.tactics = await this.loadTactics();

    return {
      lessons: this.lessons,
      tactics: this.tactics,
      lastUpdated: Date.now()
    };
  }

  /**
   * Load lessons from markdown file
   */
  private async loadLessons(): Promise<Lesson[]> {
    try {
      const content = await fs.promises.readFile(this.lessonsPath, 'utf-8');
      return this.parseLessonsMarkdown(content);
    } catch (error) {
      console.warn(`Could not load lessons from ${this.lessonsPath}:`, error);
      return [];
    }
  }

  /**
   * Load tactics from markdown file
   */
  private async loadTactics(): Promise<string> {
    try {
      return await fs.promises.readFile(this.tacticsPath, 'utf-8');
    } catch (error) {
      console.warn(`Could not load tactics from ${this.tacticsPath}:`, error);
      return '';
    }
  }

  /**
   * Parse lessons from markdown format
   */
  private parseLessonsMarkdown(content: string): Lesson[] {
    const lessons: Lesson[] = [];
    const lessonRegex = /### (LESSON-\d+)\s*\n([\s\S]*?)(?=###|## |$)/g;

    let match;
    while ((match = lessonRegex.exec(content)) !== null) {
      const id = match[1];
      const body = match[2];

      const lesson = this.parseLessonBody(id, body);
      if (lesson) {
        lessons.push(lesson);
      }
    }

    return lessons;
  }

  /**
   * Parse individual lesson body
   */
  private parseLessonBody(id: string, body: string): Lesson | null {
    const extractField = (field: string): string => {
      const regex = new RegExp(`\\*\\*${field}\\*\\*:\\s*(.+?)(?=\\n|$)`, 'i');
      const match = body.match(regex);
      return match ? match[1].trim() : '';
    };

    const date = extractField('Date');
    const context = extractField('Context');
    const failedSelector = extractField('Failed Selector').replace(/`/g, '');
    const rootCause = extractField('Root Cause');
    const fixedSelector = extractField('Fixed Selector').replace(/`/g, '');
    const preventionRule = extractField('Prevention Rule');

    if (!failedSelector || !fixedSelector) {
      return null;
    }

    return {
      id,
      date,
      context,
      failedSelector,
      rootCause,
      fixedSelector,
      preventionRule
    };
  }

  /**
   * Get all lessons
   */
  getLessons(): Lesson[] {
    return [...this.lessons];
  }

  /**
   * Get tactics content
   */
  getTactics(): string {
    return this.tactics;
  }

  /**
   * Get a specific lesson by ID
   */
  getLesson(id: string): Lesson | undefined {
    return this.lessons.find((lesson) => lesson.id === id);
  }

  /**
   * Add a new lesson (with duplicate prevention)
   */
  addLesson(lesson: Omit<Lesson, 'id'>): Lesson | null {
    // Check for duplicate - same failedSelector and fixedSelector
    const isDuplicate = this.lessons.some(
      (existing) =>
        existing.failedSelector === lesson.failedSelector &&
        existing.fixedSelector === lesson.fixedSelector
    );

    if (isDuplicate) {
      console.log(`⏭️ Lesson already exists for selector "${lesson.failedSelector}", skipping`);
      return null;
    }

    const newId = this.generateLessonId();
    const newLesson: Lesson = {
      ...lesson,
      id: newId,
      date: lesson.date || new Date().toISOString().split('T')[0]
    };

    this.lessons.push(newLesson);
    this.isDirty = true;

    return newLesson;
  }

  /**
   * Update an existing lesson
   */
  updateLesson(id: string, updates: Partial<Lesson>): boolean {
    const index = this.lessons.findIndex((lesson) => lesson.id === id);
    if (index === -1) {
      return false;
    }

    this.lessons[index] = { ...this.lessons[index], ...updates };
    this.isDirty = true;

    return true;
  }

  /**
   * Delete a lesson
   */
  deleteLesson(id: string): boolean {
    const index = this.lessons.findIndex((lesson) => lesson.id === id);
    if (index === -1) {
      return false;
    }

    this.lessons.splice(index, 1);
    this.isDirty = true;

    return true;
  }

  /**
   * Search lessons by selector pattern
   */
  searchBySelector(selector: string): Lesson[] {
    const normalized = selector.toLowerCase();
    return this.lessons.filter(
      (lesson) =>
        lesson.failedSelector.toLowerCase().includes(normalized) ||
        lesson.fixedSelector.toLowerCase().includes(normalized)
    );
  }

  /**
   * Search lessons by context
   */
  searchByContext(context: string): Lesson[] {
    const normalized = context.toLowerCase();
    return this.lessons.filter((lesson) =>
      lesson.context.toLowerCase().includes(normalized)
    );
  }

  /**
   * Get lessons relevant to a selector
   */
  findRelevantLessons(selector: string, context: string): Lesson[] {
    const relevant: Lesson[] = [];

    // Exact selector matches
    const exactMatches = this.lessons.filter(
      (lesson) => lesson.failedSelector === selector
    );
    relevant.push(...exactMatches);

    // Pattern matches (e.g., same class, similar structure)
    const selectorParts = selector.split(/[\s>+~]/);
    const patternMatches = this.lessons.filter((lesson) => {
      const lessonParts = lesson.failedSelector.split(/[\s>+~]/);
      return selectorParts.some((part) =>
        lessonParts.some(
          (lp) => lp.includes(part) || part.includes(lp)
        )
      );
    });

    // Add pattern matches not already included
    patternMatches.forEach((match) => {
      if (!relevant.find((r) => r.id === match.id)) {
        relevant.push(match);
      }
    });

    // Context matches
    const contextMatches = this.searchByContext(context);
    contextMatches.forEach((match) => {
      if (!relevant.find((r) => r.id === match.id)) {
        relevant.push(match);
      }
    });

    return relevant;
  }

  /**
   * Save lessons back to the markdown file
   */
  async save(): Promise<void> {
    if (!this.isDirty) {
      return;
    }

    const content = this.generateLessonsMarkdown();
    await fs.promises.writeFile(this.lessonsPath, content, 'utf-8');
    this.isDirty = false;
  }

  /**
   * Generate markdown content from lessons
   */
  private generateLessonsMarkdown(): string {
    const lines: string[] = [
      '# Healix Lessons Learned',
      '',
      '> This file serves as the persistent memory for the Healix agent. Each lesson represents a failure that was analyzed and corrected. The agent uses these lessons to avoid repeating mistakes.',
      '',
      '---',
      '',
      '## Lesson Format',
      '',
      'Each lesson follows this structure:',
      '- **ID**: Unique identifier (LESSON-XXX)',
      '- **Date**: When the lesson was learned',
      '- **Context**: The scenario and page state',
      '- **Failed Selector**: What didn\'t work',
      '- **Root Cause**: Why it failed',
      '- **Fixed Selector**: What works instead',
      '- **Prevention Rule**: How to avoid this in the future',
      '',
      '---',
      '',
      '## Lessons',
      ''
    ];

    this.lessons.forEach((lesson) => {
      lines.push(`### ${lesson.id}`);
      lines.push(`- **Date**: ${lesson.date}`);
      lines.push(`- **Context**: ${lesson.context}`);
      lines.push(`- **Failed Selector**: \`${lesson.failedSelector}\``);
      lines.push(`- **Root Cause**: ${lesson.rootCause}`);
      lines.push(`- **Fixed Selector**: \`${lesson.fixedSelector}\``);
      lines.push(`- **Prevention Rule**: ${lesson.preventionRule}`);
      lines.push('');
    });

    // Add statistics
    lines.push('---');
    lines.push('');
    lines.push('## Statistics');
    lines.push('');
    lines.push(`- **Total Lessons**: ${this.lessons.length}`);
    lines.push(`- **Last Updated**: ${new Date().toISOString()}`);
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('## Usage Notes');
    lines.push('');
    lines.push('The Healix agent reads this file before each test run to:');
    lines.push('1. Avoid known selector patterns that fail');
    lines.push('2. Apply prevention rules proactively');
    lines.push('3. Use fixed selectors when encountering similar contexts');
    lines.push('');
    lines.push('New lessons are automatically appended when the self-healing loop successfully recovers from a failure.');

    return lines.join('\n');
  }

  /**
   * Generate a new unique lesson ID
   */
  private generateLessonId(): string {
    const existingIds = this.lessons.map((l) => l.id);
    let maxNum = 0;

    existingIds.forEach((id) => {
      const match = id.match(/LESSON-(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) {
          maxNum = num;
        }
      }
    });

    return `LESSON-${String(maxNum + 1).padStart(3, '0')}`;
  }

  /**
   * Export lessons as JSON
   */
  exportAsJson(): string {
    return JSON.stringify(
      {
        lessons: this.lessons,
        exportedAt: new Date().toISOString()
      },
      null,
      2
    );
  }

  /**
   * Import lessons from JSON
   */
  importFromJson(json: string): number {
    try {
      const data = JSON.parse(json);
      if (!Array.isArray(data.lessons)) {
        throw new Error('Invalid JSON format: missing lessons array');
      }

      let imported = 0;
      data.lessons.forEach((lesson: Lesson) => {
        if (!this.lessons.find((l) => l.id === lesson.id)) {
          this.lessons.push(lesson);
          imported++;
        }
      });

      if (imported > 0) {
        this.isDirty = true;
      }

      return imported;
    } catch (error) {
      console.error('Failed to import lessons:', error);
      return 0;
    }
  }

  /**
   * Get memory state for passing to other modules
   */
  getState(): MemoryState {
    return {
      lessons: this.getLessons(),
      tactics: this.getTactics(),
      lastUpdated: Date.now()
    };
  }
}

export default Memory;

