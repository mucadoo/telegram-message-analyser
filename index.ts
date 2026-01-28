import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import pLimit from 'p-limit';
import { Analyzer } from './src/services/Analyzer.js';
import { Logger } from './src/services/Logger.js';
import { sleep } from './src/utils.js';
import { TelegramMessage, Config } from './src/types.js';

dotenv.config();

const RESUME_PATH = 'resume.json';

async function main() {
  const isReset = process.argv.includes('--reset');
  const args = process.argv.filter(arg => arg !== '--reset');

  if (isReset) {
    console.log('Reset flag detected. Clearing previous progress and logs...');
    if (fs.existsSync(RESUME_PATH)) fs.unlinkSync(RESUME_PATH);
    if (fs.existsSync('analysis_log.csv')) fs.unlinkSync('analysis_log.csv');
    if (fs.existsSync('analysis_log.html')) fs.unlinkSync('analysis_log.html');
  }

  const config: Config = {
    exportPath: args[2] || process.env.TELEGRAM_EXPORT_PATH || '',
    customPrompt: args[3] || process.env.ANALYSIS_PROMPT || '',
    apiKey: args[4] || process.env.GOOGLE_GENAI_API_KEY || '',
    modelName: args[5] || process.env.MODEL_NAME || '',
    batchSize: parseInt(args[6] || process.env.BATCH_SIZE || '10', 10),
    waitTime: parseInt(args[7] || process.env.WAIT_TIME || '5000', 10),
    concurrencyLimit: parseInt(args[8] || process.env.CONCURRENCY_LIMIT || '1', 10)
  };

  if (!config.exportPath || !config.customPrompt || !config.apiKey || !config.modelName) {
    console.error('Usage: tsx index.ts [path] "[prompt]" [api_key] [model_name] [batch_size] [wait_time] [concurrency_limit] [--reset]');
    console.error('Alternatively, set the following in your .env file:');
    console.error('- TELEGRAM_EXPORT_PATH');
    console.error('- ANALYSIS_PROMPT');
    console.error('- GOOGLE_GENAI_API_KEY');
    console.error('- MODEL_NAME');
    console.error('- BATCH_SIZE (optional, default: 10)');
    console.error('- WAIT_TIME (optional, default: 5000)');
    console.error('- CONCURRENCY_LIMIT (optional, default: 1)');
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

  const batches: TelegramMessage[][] = [];
  for (let i = 0; i < messagesToProcess.length; i += config.batchSize) {
    batches.push(messagesToProcess.slice(i, i + config.batchSize));
  }

  console.log(`Processing ${messagesToProcess.length} messages in ${batches.length} batches (Concurrency: ${config.concurrencyLimit})`);

  const limit = pLimit(config.concurrencyLimit);
  const completedIndices = new Set<number>();
  let lastSavedId = lastId;

  const updateResume = () => {
    let highestContinuousIndex = -1;
    let i = 0;
    while (completedIndices.has(i)) {
      highestContinuousIndex = i;
      i++;
    }
    if (highestContinuousIndex !== -1) {
      const lastMsgId = batches[highestContinuousIndex][batches[highestContinuousIndex].length - 1].id;
      if (lastMsgId > lastSavedId) {
        fs.writeFileSync(RESUME_PATH, JSON.stringify({ lastId: lastMsgId }));
        lastSavedId = lastMsgId;
      }
    }
  };

  const processBatchTask = async (batch: TelegramMessage[], batchIndex: number): Promise<void> => {
    let success = false;
    let attempts = 0;
    const maxAttempts = 3;

    while (!success && attempts < maxAttempts) {
      attempts++;
      if (attempts > 1) {
        console.log(`Retrying batch ${batchIndex + 1}/${batches.length} (IDs: ${batch[0].id} - ${batch[batch.length - 1].id}) (Attempt ${attempts}/${maxAttempts})...`);
      } else {
        console.log(`Processing batch ${batchIndex + 1}/${batches.length} of ${batch.length} messages (Start ID: ${batch[0].id})`);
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

        completedIndices.add(batchIndex);
        updateResume();
        
        success = true;
        // Apply wait time after successful batch processing
        if (config.waitTime > 0) {
          await sleep(config.waitTime);
        }
      } catch (error: any) {
        console.error(`Error processing batch ${batchIndex + 1}:`, error.message || error);
        
        if (await handleRateLimit(error)) {
          attempts--; // Don't count rate-limit pauses against maxAttempts
        } else {
          await sleep(5000);
        }
      }
    }

    if (!success) {
      console.error(`❌ Failed batch ${batchIndex + 1} starting at ${batch[0].id} after ${maxAttempts} attempts. Skipping.`);
    }
  };

  const tasks = batches.map((batch, index) => limit(() => processBatchTask(batch, index)));
  await Promise.all(tasks);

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
