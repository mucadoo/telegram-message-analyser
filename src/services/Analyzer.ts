import fs from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import { TelegramMessage, AnalysisResult } from '../types.js';
import { flattenTelegramText } from '../utils.js';

export class Analyzer {
  private genAI: GoogleGenerativeAI;
  private fileManager: GoogleAIFileManager;
  private readonly modelName: string;

  constructor(apiKey: string, modelName: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.fileManager = new GoogleAIFileManager(apiKey);
    this.modelName = modelName;
  }

  public async analyzeBatch(messages: TelegramMessage[], exportPath: string, customPrompt: string): Promise<AnalysisResult[]> {
    const model = this.genAI.getGenerativeModel({ model: this.modelName });
    
    let promptParts: any[] = [
      `Instruction: ${customPrompt}

      Analyze the following list of Telegram messages. For EACH message, determine if it is relevant according to the instruction.
      You MUST strictly follow all rules and output requirements specified in the Instruction above when generating the "actionOutput".

      Provide a JSON response as an ARRAY of objects, one for each message. Each object must have this format:
      {
        "id": number,
        "isRelevant": boolean,
        "reason": "string (short explanation)",
        "actionOutput": "string (The requested output content. You MUST return a plain string here, NOT an object or array. If the instruction requires multiple pieces of information or mentions multiple roles, combine them all into this single string with clear formatting and headers. ALWAYS include the mandatory draft message if the instruction's criteria are met.)"
      }
      
      If a message contains an image, it will be provided immediately after its text description. Use the image for your analysis of that specific message.
      
      Messages to analyze:`
    ];

    for (const msg of messages) {
      const textContent = flattenTelegramText(msg.text);
      promptParts.push(`\n--- MESSAGE ID: ${msg.id} ---\nText: ${textContent || '[No text content]'}`);
      
      if (msg.photo) {
        const photoPath = path.join(exportPath, msg.photo);
        if (fs.existsSync(photoPath)) {
          try {
            const uploadResult = await this.fileManager.uploadFile(photoPath, {
              mimeType: 'image/jpeg',
              displayName: `Message ${msg.id} Photo`,
            });
            promptParts.push({
              fileData: {
                mimeType: uploadResult.file.mimeType,
                fileUri: uploadResult.file.uri,
              },
            });
          } catch (error) {
            console.error(`Failed to upload photo for message ${msg.id}:`, error);
          }
        }
      }
    }

    const result = await model.generateContent(promptParts);
    const response = await result.response;
    const responseText = response.text();
    
    try {
      const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/) || responseText.match(/```\s*([\s\S]*?)\s*```/);
      const cleanJson = jsonMatch ? jsonMatch[1].trim() : responseText.trim();
      
      const parsed = JSON.parse(cleanJson);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch (e) {
      console.error('Failed to parse AI response as JSON:', responseText);
      throw new Error('Invalid JSON response from AI');
    }
  }
}
