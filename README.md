# Telegram Gemini Analyzer

A CLI tool to analyze Telegram `result.json` exports using Gemini 2.5 Flash.

## Features
- **Dynamic Analysis**: Customizable prompt for relevance and output format via command-line.
- **Smart Text Parsing**: Flattens Telegram's complex text structure into strings.
- **Multimodal Analysis**: Uploads and analyzes photos in messages.
- **JSON Output**: Requests structured JSON from Gemini.
- **Actionable Content**: Generates draft messages, summaries, or any custom output based on your prompt.
- **Rate Limiting**: Strictly 1 request every 8 seconds (7.5 RPM) for free tier safety.
- **Progress Tracking**: Resumes from the last processed message using `resume.json`.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file with your configuration (optional if using command-line arguments):
   ```
   GOOGLE_GENAI_API_KEY=your_api_key_here
   TELEGRAM_EXPORT_PATH=./DataExport_Chat
   ANALYSIS_PROMPT="Your custom analysis prompt"
   ```

## Usage

You can provide the configuration via command-line arguments or environment variables in `.env`. Command-line arguments take priority.

### Option 1: Command-line arguments
```bash
npx tsx index.ts ./DataExport_Chat "analyse fruits..." YOUR_API_KEY
```

### Option 2: Environment variables (.env)
If you have set the values in your `.env` file, you can simply run:
```bash
npx tsx index.ts
```

### Option 3: Mixed
```bash
npx tsx index.ts ./AnotherExport
```
(Uses path from argument, and prompt/key from `.env`)

## Output Format

Results are appended to `analysis_log.csv` as a comma-separated values file with the following columns:
- `Date`: Timestamp of the analysis.
- `ID`: Telegram message ID.
- `Relevant`: YES/NO.
- `Reason`: Short explanation from Gemini.
- `ActionOutput`: The requested output content (draft email, summary, etc.).

All values are properly escaped for CSV compatibility.
