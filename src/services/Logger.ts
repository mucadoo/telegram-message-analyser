import fs from 'fs';
import path from 'path';
import { TelegramMessage, AnalysisResult } from '../types.js';
import { escapeCSV, escapeHTML } from '../utils.js';

export class Logger {
  private logPath: string = 'analysis_log.csv';
  private htmlPath: string = 'analysis_log.html';

  constructor(private exportPath: string) {
    this.initCSV();
    this.initHTML();
  }

  private initCSV() {
    if (!fs.existsSync(this.logPath)) {
      const headers = ['Date', 'ID', 'Relevant', 'Reason', 'ActionOutput'].join(',') + '\n';
      fs.writeFileSync(this.logPath, headers);
    }
  }

  private initHTML() {
    if (!fs.existsSync(this.htmlPath)) {
      const htmlHeader = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Telegram Analysis Log</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #333; max-width: 1000px; margin: 0 auto; padding: 20px; background-color: #f5f7f9; }
        h1 { color: #2c3e50; text-align: center; border-bottom: 2px solid #3498db; padding-bottom: 10px; }
        .message-card { background: #fff; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); margin-bottom: 25px; overflow: hidden; border-left: 5px solid #bdc3c7; transition: transform 0.2s; }
        .message-card:hover { transform: translateY(-2px); box-shadow: 0 4px 15px rgba(0,0,0,0.1); }
        .message-card.relevant { border-left-color: #27ae60; }
        .message-card.not-relevant { border-left-color: #e74c3c; opacity: 0.8; }
        .card-header { background: #f8f9fa; padding: 10px 15px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #eee; font-size: 0.85em; color: #7f8c8d; }
        .card-body { padding: 15px; }
        .status-badge { display: inline-block; padding: 3px 10px; border-radius: 20px; font-size: 0.75em; font-weight: bold; text-transform: uppercase; margin-bottom: 10px; }
        .relevant .status-badge { background: #eafaf1; color: #27ae60; }
        .not-relevant .status-badge { background: #fdedec; color: #e74c3c; }
        .reason-box { font-style: italic; color: #5d6d7e; margin-bottom: 15px; padding-left: 10px; border-left: 3px solid #eee; }
        .action-output { background: #2c3e50; color: #ecf0f1; padding: 15px; border-radius: 5px; font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 0.9em; white-space: pre-wrap; overflow-x: auto; }
        .photo-container { margin-top: 15px; text-align: center; }
        .photo { max-width: 100%; max-height: 500px; border-radius: 4px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }
        .meta-id { font-weight: bold; color: #34495e; }
    </style>
</head>
<body>
    <h1>Telegram Analysis Log</h1>
    <div id="log-container">
`;
      fs.writeFileSync(this.htmlPath, htmlHeader);
    }
  }

  public logResult(result: AnalysisResult, msg: TelegramMessage) {
    const date = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const relevantStr = result.isRelevant ? 'YES' : 'NO';

    // CSV
    const csvLine = [
      escapeCSV(date),
      escapeCSV(msg.id),
      escapeCSV(relevantStr),
      escapeCSV(result.reason),
      escapeCSV(result.actionOutput)
    ].join(',') + '\n';
    fs.appendFileSync(this.logPath, csvLine);

    // HTML
    const relevantClass = result.isRelevant ? 'relevant' : 'not-relevant';
    const photoPath = msg.photo ? path.join(this.exportPath, msg.photo).replace(/\\/g, '/') : null;
    const photoHtml = photoPath ? `
        <div class="photo-container">
            <img src="${escapeHTML(photoPath)}" class="photo" alt="Message ${msg.id} Photo">
        </div>` : '';

    const htmlSnippet = `
    <div class="message-card ${relevantClass}">
        <div class="card-header">
            <span class="meta-id">ID: ${msg.id}</span>
            <span>${date}</span>
        </div>
        <div class="card-body">
            <span class="status-badge">${relevantStr}</span>
            <div class="reason-box"><strong>Reason:</strong> ${escapeHTML(result.reason)}</div>
            <div class="action-output">${escapeHTML(result.actionOutput)}</div>
            ${photoHtml}
        </div>
    </div>
`;
    fs.appendFileSync(this.htmlPath, htmlSnippet);
  }
}
