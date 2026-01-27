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

## Progress Tracking

The script automatically tracks its progress using a file named `resume.json` in the project root. 

- **How it works**: After successfully processing each message, the script saves the message ID to `resume.json`.
- **Resuming**: When you restart the script, it reads the last processed ID from this file and skips all messages with an ID less than or equal to it. This prevents double-processing (and double-billing/rate-limiting) if the script is interrupted.
- **Manual Reset**: To re-analyze the entire export from the beginning, simply delete the `resume.json` file.

## How to Export Telegram Data

To use this tool, you must export your chat data in JSON format from Telegram Desktop:

1. **Open Telegram Desktop** (this feature is not available on mobile or web).
2. Go to **Settings** > **Advanced** > **Export Telegram data**.
3. In the export settings:
   - Select the types of data you want (e.g., **Personal chats**).
   - **Photos**: If your analysis prompt involves images, ensure "Photos" is selected.
   - **Format (CRITICAL)**: Change the "Format" selection from "HTML" to **JSON**.
4. Click **Export**.
5. Once finished, Telegram will create a folder (e.g., `ChatExport_2024-01-27`). This folder contains the `result.json` file and the `photos` folder. Use the path to this folder as your `TELEGRAM_EXPORT_PATH`.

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
