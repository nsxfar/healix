# 🧬 Healix - Autonomous Self-Healing QA Agent

An intelligent web testing agent powered by **GitHub Copilot SDK** that uses LLM reasoning to interact with web pages, validate results, and learn from mistakes.

## 🌟 Features

- **Autonomous Navigation**: AI-driven decision making for web interactions
- **Self-Healing Tests**: Automatic selector repair when elements change
- **Persistent Memory**: Learns from failures and avoids repeating mistakes
- **Human-in-the-Loop**: CLI-based guidance when AI confidence is low
- **Rich Reporting**: Detailed Playwright reports with traces, videos, and screenshots
- **GitHub Copilot Integration**: Powered by the official GitHub Copilot SDK

## 📁 Project Structure

```
Healix/
├── data/
│   ├── use-cases.json     # E2E test scenarios
│   ├── lessons.md         # Persistent memory (learned patterns)
│   └── tactics.md         # Best practices for Playwright
├── src/
│   ├── agent/
│   │   ├── observer.ts    # DOM analysis and semantic mapping
│   │   ├── reasoner.ts    # LLM integration and decision making
│   │   ├── executor.ts    # Action execution with human-in-loop
│   │   └── memory.ts      # CRUD for lessons.md
│   ├── utils/
│   │   └── global-setup.ts
│   └── types.ts           # TypeScript interfaces
├── tests/
│   └── autonomous.spec.ts # Main autonomous test loop
├── playwright.config.ts
├── package.json
└── .env
```

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18.0.0
- npm or yarn

### Installation

```bash
# Clone the repository
cd Healix

# Install dependencies
npm install

# Install Playwright browsers
npx playwright install chromium

# Configure environment
cp .env.example .env
# Edit .env with your API keys
```

### Configuration

The SDK uses GitHub CLI authentication automatically. Make sure you're logged in:

```bash
# Login to GitHub CLI (required for Copilot SDK)
gh auth login

# Verify you're logged in
gh auth status
```

Edit `.env` file for optional settings:

```env
# Optional: Copilot model to use (default: gpt-4.1)
COPILOT_MODEL=gpt-4.1

# Optional: Base URL for testing
BASE_URL=https://example.com

# Agent behavior
HUMAN_IN_LOOP_MODE=on-low-confidence  # always | on-low-confidence | never
MAX_RETRY_ATTEMPTS=3
```

### Running Tests

```bash
# Run all autonomous tests
npm test

# Run with headed browser (watch mode)
npm run test:headed

# Run with Playwright debug mode
npm run test:debug

# View test report
npm run report
```

## 🧠 How It Works

### The Autonomous Loop

1. **Observe**: Extract semantic map of interactive elements from DOM
2. **Reason**: LLM decides next action based on current state and intent
3. **Execute**: Perform action with optional human confirmation
4. **Validate**: Check if step succeeded, trigger self-healing if not
5. **Learn**: Store lessons from failures for future reference

### Self-Healing Mechanism

When an action fails:

1. Capture error and current DOM state
2. Send to LLM with previous lessons
3. LLM analyzes root cause and suggests fix
4. Retry with repaired selector
5. Store lesson if successful

### Confidence Thresholds

| Confidence | Action |
|------------|--------|
| ≥ 0.7 | Execute action normally |
| 0.5 - 0.7 | Request deep DOM scan |
| < 0.5 | Request human guidance |

## 📋 Use Cases

Define test scenarios in `data/use-cases.json`:

```json
{
  "useCases": [
    {
      "id": "uc-001",
      "name": "Login Flow",
      "description": "Authenticate a user",
      "goal": "User should be logged in",
      "startUrl": "https://example.com/login",
      "steps": [
        {
          "intent": "Enter username",
          "expectedOutcome": "Username field populated"
        }
      ],
      "testData": {
        "username": "testuser@example.com"
      },
      "successCriteria": [
        "Dashboard is visible"
      ]
    }
  ]
}
```

## 📊 Reports and Evidence

Playwright is configured to capture:

- **HTML Reports**: Detailed step-by-step execution
- **Traces**: Full trace files for debugging
- **Videos**: Recorded on test failure
- **Screenshots**: Captured on test failure

View reports:

```bash
npm run report
```

## 🔧 API Reference

### Observer

```typescript
const observer = new Observer(page);
const semanticMap = await observer.scan();      // Quick scan
const detailedMap = await observer.deepScan();  // Detailed scan
```

### Reasoner

```typescript
const reasoner = new Reasoner(config);
reasoner.loadMemory(lessons, tactics);

const decision = await reasoner.decide(map, intent, useCase);
const repair = await reasoner.repairSelector(map, failedAction, error);
const goalCheck = await reasoner.checkGoal(map, useCase);
```

### Executor

```typescript
const executor = new Executor(page, options);
const result = await executor.execute(decision);
const humanInput = await executor.requestHumanHelp(context);
```

### Memory

```typescript
const memory = new Memory();
await memory.load();
memory.addLesson(lesson);
await memory.save();
```

## 🤝 Human-in-the-Loop

When the agent needs help, it prompts via CLI:

```
════════════════════════════════════════════════════
🆘 HEALIX NEEDS YOUR HELP
════════════════════════════════════════════════════

📎 Current Intent: Click the submit button
🌐 Page: https://example.com/form
📑 Title: Contact Form

📋 Available Elements:
   1. [button] Submit
   2. [button] Cancel
   3. [input] Email

Please provide guidance:
  - Enter a selector to click
  - Type "skip" to skip this step
  - Type "abort" to stop the test

Your input: _
```

## 📝 License

MIT

## 🙏 Acknowledgments

- [Playwright](https://playwright.dev/) - Browser automation
- [GitHub Copilot SDK](https://github.com/github/copilot-sdk) - LLM reasoning
- [TypeScript](https://typescriptlang.org/) - Type safety

