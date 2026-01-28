export interface TelegramMessage {
  id: number;
  type: string;
  text: any;
  photo?: string;
  date?: string;
  [key: string]: any;
}

export interface AnalysisResult {
  id: number;
  isRelevant: boolean;
  reason: string;
  actionOutput: string;
}

export interface Config {
  exportPath: string;
  customPrompt: string;
  apiKey: string;
  modelName: string;
  batchSize: number;
  waitTime: number;
  concurrencyLimit: number;
}
