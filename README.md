# Telegram Gemini Analyzer

A CLI tool to analyze Telegram `result.json` exports using Gemini 2.5 Flash-Lite (optimized for 2026 free tier limits).

## Features
- **Dynamic Analysis**: Customizable prompt for relevance and output format via command-line.
- **Smart Text Parsing**: Flattens Telegram's complex text structure into strings.
- **Multimodal Analysis**: Uploads and analyzes photos in messages.
- **Batch Processing**: Processes up to 10 messages per request to optimize daily quota usage.
- **JSON Output**: Requests structured JSON from Gemini.
- **Actionable Content**: Generates draft messages, summaries, or any custom output based on your prompt.
- **2026 Optimized Rate Limiting**: 1 request every 5 seconds (respecting the 15 RPM limit while maximizing throughput).
- **Progress Tracking**: Resumes from the last processed message using `resume.json`.

## 2026 API Limits (Free Tier)
This tool is configured to use **Gemini 2.5 Flash-Lite**, which provides:
- **1,000 Requests Per Day (RPD)**
- **15 Requests Per Minute (RPM)**
- **Batching**: By processing 10 messages per request, you can analyze up to **10,000 messages per day** for free.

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
   MODEL_NAME=gemini-2.5-flash-lite
   BATCH_SIZE=10
   WAIT_TIME=5000
   ```

## Usage

You can provide the configuration via command-line arguments or environment variables in `.env`. Command-line arguments take priority.

### Option 1: Command-line arguments
```bash
npx tsx index.ts [path] "[prompt]" [api_key] [model_name] [batch_size] [wait_time]
```
Example:
```bash
npx tsx index.ts ./DataExport_Chat "analyse fruits..." YOUR_API_KEY gemini-2.5-flash-lite 10 5000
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

The tool generates two types of output in the project root:

1.  **analysis_log.csv**: A machine-readable file with the following columns:
    - `Date`: Timestamp of the analysis.
    - `ID`: Telegram message ID.
    - `Relevant`: YES/NO.
    - `Reason`: Short explanation from Gemini.
    - `ActionOutput`: The requested output content.

2.  **analysis_log.html**: A human-friendly visual log that includes:
    - All information from the CSV.
    - **Image previews** for messages that contain photos.
    - Color-coded cards for relevant (green) and non-relevant (red) messages.
    - Professional styling for easy review of the AI's findings.

All values are properly escaped for both CSV and HTML compatibility.
