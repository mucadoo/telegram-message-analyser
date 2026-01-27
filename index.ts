import fs from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import dotenv from 'dotenv';

dotenv.config();

// Use Gemini 2.5 Flash as requested
const MODEL_NAME = 'gemini-2.5-flash';

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Telegram text can be a string or an array of objects (entities).
 * Helper function to flatten it into one string.
 */
function flattenTelegramText(text: any): string {
  if (typeof text === 'string') {
    return text;
  }
  if (Array.isArray(text)) {
    return text.map(item => {
      if (typeof item === 'string') {
        return item;
      }
      return item.text || '';
    }).join('');
  }
  return '';
}

/**
 * Helper to escape CSV values.
 */
function escapeCSV(val: string | number): string {
  const str = String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

async function analyzeMessage(message: any, exportPath: string, genAI: GoogleGenerativeAI, fileManager: GoogleAIFileManager, customPrompt: string) {
  const model = genAI.getGenerativeModel({ model: MODEL_NAME });
  const textContent = flattenTelegramText(message.text);
  
  if (!textContent && !message.photo) {
    return { isRelevant: false, reason: 'Empty message', actionOutput: '' };
  }

  let promptParts: any[] = [
    `Instruction: ${customPrompt}

    Provide a JSON response with the following format:
    {
      "isRelevant": boolean,
      "reason": "string (short explanation)",
      "actionOutput": "string (The requested output content, if any)"
    }
    
    If the message contains an image, use it for your analysis as well.

    Message Text: ${textContent}`
  ];

  if (message.photo) {
    const photoPath = path.join(exportPath, message.photo);
    if (fs.existsSync(photoPath)) {
      try {
        const uploadResult = await fileManager.uploadFile(photoPath, {
          mimeType: 'image/jpeg', // Telegram photos are usually jpeg
          displayName: `Message ${message.id} Photo`,
        });
        promptParts.push({
          fileData: {
            mimeType: uploadResult.file.mimeType,
            fileUri: uploadResult.file.uri,
          },
        });
      } catch (error) {
        console.error(`Failed to upload photo for message ${message.id}:`, error);
      }
    }
  }

  const result = await model.generateContent(promptParts);
  const response = await result.response;
  const responseText = response.text();
  
  // Try to parse JSON from response
  try {
    // Robust extraction of JSON from markdown code blocks
    const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/) || responseText.match(/```\s*([\s\S]*?)\s*```/);
    const cleanJson = jsonMatch ? jsonMatch[1].trim() : responseText.trim();
    
    const parsed = JSON.parse(cleanJson);
    return {
      isRelevant: !!parsed.isRelevant,
      reason: parsed.reason || '',
      actionOutput: parsed.actionOutput || ''
    };
  } catch (e) {
    return { isRelevant: false, reason: responseText, actionOutput: '' };
  }
}

async function main() {
  const exportPath = process.argv[2] || process.env.TELEGRAM_EXPORT_PATH;
  const customPrompt = process.argv[3] || process.env.ANALYSIS_PROMPT;
  const API_KEY = process.argv[4] || process.env.GOOGLE_GENAI_API_KEY;

  if (!exportPath || !customPrompt || !API_KEY) {
    console.error('Usage: tsx index.ts [path] "[prompt]" [api_key]');
    console.error('Alternatively, set the following in your .env file:');
    console.error('- TELEGRAM_EXPORT_PATH');
    console.error('- ANALYSIS_PROMPT');
    console.error('- GOOGLE_GENAI_API_KEY');
    process.exit(1);
  }

  const genAI = new GoogleGenerativeAI(API_KEY);
  const fileManager = new GoogleAIFileManager(API_KEY);

  const resultJsonPath = path.join(exportPath, 'result.json');
  if (!fs.existsSync(resultJsonPath)) {
    console.error(`Could not find result.json in ${exportPath}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(resultJsonPath, 'utf8'));
  const messages = data.messages || [];

  const resumePath = 'resume.json';
  let lastId = 0;
  if (fs.existsSync(resumePath)) {
    lastId = JSON.parse(fs.readFileSync(resumePath, 'utf8')).lastId || 0;
  }

  console.log(`Starting/Resuming from message ID: ${lastId}`);
  
  const logPath = 'analysis_log.csv';
  
  // Initialize CSV with headers if it doesn't exist
  if (!fs.existsSync(logPath)) {
    const headers = ['Date', 'ID', 'Relevant', 'Reason', 'ActionOutput'].join(',') + '\n';
    fs.writeFileSync(logPath, headers);
  }

  for (const msg of messages) {
    if (msg.type !== 'message') continue;
    if (msg.id <= lastId) continue;

    console.log(`Processing message ID: ${msg.id}`);

    try {
      const analysis = await analyzeMessage(msg, exportPath, genAI, fileManager, customPrompt);
      
      const date = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const relevantStr = analysis.isRelevant ? 'YES' : 'NO';
      
      const csvLine = [
        escapeCSV(date),
        escapeCSV(msg.id),
        escapeCSV(relevantStr),
        escapeCSV(analysis.reason),
        escapeCSV(analysis.actionOutput)
      ].join(',') + '\n';
      
      fs.appendFileSync(logPath, csvLine);
      
      // Update resume.json
      fs.writeFileSync(resumePath, JSON.stringify({ lastId: msg.id }));
      
      console.log(`Processed ${msg.id}: ${relevantStr}`);

      // Rate limiting: 1 request every 8 seconds
      await sleep(8000);
    } catch (error) {
      console.error(`Error processing message ${msg.id}:`, error);
      // Wait before retry if needed, but here we just continue to next or stop?
      // Free tier error often means we hit limit.
      await sleep(10000);
    }
  }

  console.log('Finished processing messages.');
}

main().catch(console.error);
