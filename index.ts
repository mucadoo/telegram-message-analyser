import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Analyzer } from './src/services/Analyzer.js';
import { Logger } from './src/services/Logger.js';
import { sleep } from './src/utils.js';
import { TelegramMessage, Config } from './src/types.js';

dotenv.config();

const RESUME_PATH = 'resume.json';

async function main() {
  const config: Config = {
    exportPath: process.argv[2] || process.env.TELEGRAM_EXPORT_PATH || '',
    customPrompt: process.argv[3] || process.env.ANALYSIS_PROMPT || '',
    apiKey: process.argv[4] || process.env.GOOGLE_GENAI_API_KEY || '',
    modelName: process.argv[5] || process.env.MODEL_NAME || 'gemini-2.5-flash-lite',
    batchSize: parseInt(process.argv[6] || process.env.BATCH_SIZE || '10', 10),
    waitTime: parseInt(process.argv[7] || process.env.WAIT_TIME || '5000', 10)
  };

  if (!config.exportPath || !config.customPrompt || !config.apiKey) {
    console.error('Usage: tsx index.ts [path] "[prompt]" [api_key] [model_name] [batch_size] [wait_time]');
    console.error('Alternatively, set the following in your .env file:');
    console.error('- TELEGRAM_EXPORT_PATH');
    console.error('- ANALYSIS_PROMPT');
    console.error('- GOOGLE_GENAI_API_KEY');
    console.error('- MODEL_NAME (optional, default: gemini-2.5-flash-lite)');
    console.error('- BATCH_SIZE (optional, default: 10)');
    console.error('- WAIT_TIME (optional, default: 5000)');
    process.exit(1);
  }

  const resultJsonPath = path.join(config.exportPath, 'result.json');
  if (!fs.existsSync(resultJsonPath)) {
    console.error(`Could not find result.json in ${config.exportPath}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(resultJsonPath, 'utf8'));
  const allMessages: TelegramMessage[] = data.messages || [];

  let lastId = 0;
  if (fs.existsSync(RESUME_PATH)) {
    lastId = JSON.parse(fs.readFileSync(RESUME_PATH, 'utf8')).lastId || 0;
  }

  console.log(`Starting/Resuming from message ID: ${lastId}`);

  const messagesToProcess = allMessages.filter(msg => msg.type === 'message' && msg.id > lastId);
  
  if (messagesToProcess.length === 0) {
    console.log('No new messages to process.');
    return;
  }

  const analyzer = new Analyzer(config.apiKey, config.modelName);
  const logger = new Logger(config.exportPath);

  for (let i = 0; i < messagesToProcess.length; i += config.batchSize) {
    const batch = messagesToProcess.slice(i, i + config.batchSize);
    let success = false;
    let attempts = 0;
    const maxAttempts = 3;

    while (!success && attempts < maxAttempts) {
      attempts++;
      if (attempts > 1) {
        console.log(`Retrying batch (IDs: ${batch[0].id} - ${batch[batch.length - 1].id}) (Attempt ${attempts}/${maxAttempts})...`);
      } else {
        console.log(`Processing batch of ${batch.length} messages starting from ID: ${batch[0].id}`);
      }

      try {
        const results = await analyzer.analyzeBatch(batch, config.exportPath, config.customPrompt);

        for (const result of results) {
          const msg = batch.find(m => m.id === result.id);
          if (msg) {
            logger.logResult(result, msg);
            console.log(`Processed ${msg.id}: ${result.isRelevant ? 'YES' : 'NO'}`);
          }
        }

        const lastBatchId = batch[batch.length - 1].id;
        fs.writeFileSync(RESUME_PATH, JSON.stringify({ lastId: lastBatchId }));
        
        success = true;
        await sleep(config.waitTime);
      } catch (error: any) {
        console.error(`Error processing batch:`, error.message || error);
        
        if (await handleRateLimit(error)) {
          attempts--; // Don't count rate-limit pauses against maxAttempts
        } else {
          await sleep(5000);
        }
      }
    }

    if (!success) {
      console.error(`❌ Failed batch starting at ${batch[0].id} after ${maxAttempts} attempts. Skipping.`);
    }
  }

  console.log('Finished processing messages.');
}

async function handleRateLimit(error: any): Promise<boolean> {
  if (error.status === 429) {
    const errorDetails = error.errorDetails || [];
    
    const isDailyLimit = errorDetails.some((detail: any) => 
      detail.violations?.some((v: any) => v.quotaId?.includes('PerDay'))
    );
    
    if (isDailyLimit) {
      console.error('❌ Daily quota exceeded for this model. Script will stop.');
      process.exit(1);
    }

    const retryInfo = errorDetails.find((d: any) => d['@type']?.includes('RetryInfo'));
    let waitTime = 10000;
    if (retryInfo?.retryDelay) {
      const match = retryInfo.retryDelay.match(/([\d\.]+)s/);
      if (match) {
        waitTime = Math.ceil(parseFloat(match[1]) * 1000) + 2000;
      }
    }
    
    console.log(`Rate limit hit. Waiting ${waitTime / 1000}s before retrying...`);
    await sleep(waitTime);
    return true;
  }
  return false;
}

main().catch(console.error);
