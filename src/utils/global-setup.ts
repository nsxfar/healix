/**
 * Healix Global Setup
 *
 * Playwright global setup file that loads the agent's memory
 * into the environment before tests start.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { Memory } from '../agent/memory';

/**
 * Global setup function executed before all tests
 */
async function globalSetup(): Promise<void> {
  console.log('\n🧠 Healix Global Setup');
  console.log('='.repeat(50));

  // Load environment variables
  dotenv.config();
  console.log('✅ Environment variables loaded');

  // Verify required environment variables
  const requiredEnvVars: string[] = [];
  const missingVars = requiredEnvVars.filter((v) => !process.env[v]);

  if (missingVars.length > 0) {
    console.warn(`⚠️  Missing environment variables: ${missingVars.join(', ')}`);
  }

  // Note: GitHub Copilot SDK uses GitHub CLI authentication
  console.log('✅ GitHub Copilot SDK will use GitHub CLI authentication');
  console.log('   Make sure you are logged in with: gh auth login');

  // Initialize memory and load lessons
  const memory = new Memory();

  try {
    const state = await memory.load();
    console.log(`✅ Loaded ${state.lessons.length} lessons from memory`);

    // Store in process environment for access during tests
    process.env.HEALIX_LESSONS_COUNT = String(state.lessons.length);
    process.env.HEALIX_MEMORY_LOADED = 'true';

    // Log relevant lessons summary
    if (state.lessons.length > 0) {
      console.log('\n📚 Recent Lessons:');
      state.lessons.slice(-3).forEach((lesson) => {
        console.log(`   - ${lesson.id}: ${lesson.context.substring(0, 50)}...`);
      });
    }
  } catch (error) {
    console.error('❌ Failed to load memory:', error);
    process.env.HEALIX_MEMORY_LOADED = 'false';
  }

  // Ensure required directories exist
  const dirs = [
    'test-results',
    'test-results/screenshots',
    'test-results/traces'
  ];

  dirs.forEach((dir) => {
    const fullPath = path.join(process.cwd(), dir);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
      console.log(`✅ Created directory: ${dir}`);
    }
  });

  // Log configuration
  console.log('\n⚙️  Configuration:');
  console.log(`   Base URL: ${process.env.BASE_URL || 'https://example.com'}`);
  console.log(`   Human-in-Loop: ${process.env.HUMAN_IN_LOOP_MODE || 'on-low-confidence'}`);
  console.log(`   Max Retries: ${process.env.MAX_RETRY_ATTEMPTS || '3'}`);

  console.log('\n' + '='.repeat(50));
  console.log('🚀 Healix Ready\n');
}

export default globalSetup;

