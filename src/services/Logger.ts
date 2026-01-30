import fs from 'fs';
import path from 'path';
import { TelegramMessage, AnalysisResult } from '../types.js';
import { escapeCSV, escapeHTML, flattenTelegramText } from '../utils.js';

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
        .original-text { background: #fdfefe; border: 1px solid #eee; padding: 10px; border-radius: 4px; font-size: 0.9em; color: #34495e; margin-bottom: 15px; white-space: pre-wrap; }
        .photo-container { margin-top: 15px; text-align: center; }
        .photo { max-width: 100%; max-height: 500px; border-radius: 4px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }
        .meta-id { font-weight: bold; color: #34495e; }
        .controls { background: #fff; padding: 15px; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); display: flex; gap: 20px; flex-wrap: wrap; align-items: center; justify-content: center; position: sticky; top: 10px; z-index: 1000; border: 1px solid #eee; }
        .control-group { display: flex; align-items: center; gap: 10px; font-size: 0.9em; font-weight: bold; color: #7f8c8d; }
        select { padding: 8px 12px; border-radius: 6px; border: 1px solid #ddd; background-color: white; color: #333; cursor: pointer; outline: none; }
        select:focus { border-color: #3498db; }
        
        .resolved-toggle { display: flex; align-items: center; gap: 5px; cursor: pointer; font-size: 0.85em; color: #7f8c8d; }
        .message-card.resolved { opacity: 0.6; filter: grayscale(0.5); }
        .message-card.resolved .card-header { background: #e9ecef; }
        
        /* Dark Mode */
        @media (prefers-color-scheme: dark) {
            body { background-color: #121212; color: #e0e0e0; }
            h1 { color: #ecf0f1; border-bottom-color: #3498db; }
            .message-card { background: #1e1e1e; border-left-color: #444; box-shadow: 0 2px 10px rgba(0,0,0,0.3); }
            .message-card.resolved { background: #1a1a1a; opacity: 0.5; }
            .card-header { background: #252525; border-bottom-color: #333; color: #bbb; }
            .message-card.resolved .card-header { background: #222; }
            .status-badge { background: #333; }
            .relevant .status-badge { background: #1b5e20; color: #81c784; }
            .not-relevant .status-badge { background: #b71c1c; color: #e57373; }
            .reason-box { color: #bdc3c7; border-left-color: #444; }
            .action-output { background: #121212; border: 1px solid #333; }
            .original-text { background: #252525; border-color: #333; color: #ccc; }
            .meta-id { color: #3498db; }
            .controls { background: #1e1e1e; border-color: #333; }
            .control-group { color: #bbb; }
            select { background-color: #252525; border-color: #444; color: #eee; }
        }
    </style>
    <script>
        const STORAGE_KEY = 'telegram_analyzer_resolved';

        function getResolvedIds() {
            try {
                const stored = localStorage.getItem(STORAGE_KEY);
                return stored ? JSON.parse(stored) : [];
            } catch (e) {
                return [];
            }
        }

        function toggleResolved(id) {
            let ids = getResolvedIds();
            const card = document.getElementById('card-' + id);
            const checkbox = document.getElementById('check-' + id);
            
            if (checkbox.checked) {
                if (!ids.includes(String(id))) ids.push(String(id));
                card.classList.add('resolved');
            } else {
                ids = ids.filter(i => i !== String(id));
                card.classList.remove('resolved');
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
            filterMessages();
        }

        function filterMessages() {
            const filter = document.getElementById('filter').value;
            const analyzedFilter = document.getElementById('analyzed-filter').value;
            const cards = document.querySelectorAll('.message-card');
            
            cards.forEach(card => {
                let showRelevance = true;
                if (filter === 'relevant') showRelevance = card.classList.contains('relevant');
                if (filter === 'not-relevant') showRelevance = card.classList.contains('not-relevant');
                
                let showAnalyzed = true;
                const isResolved = card.classList.contains('resolved');
                if (analyzedFilter === 'analyzed') showAnalyzed = isResolved;
                if (analyzedFilter === 'non-analyzed') showAnalyzed = !isResolved;
                
                card.style.display = (showRelevance && showAnalyzed) ? 'block' : 'none';
            });
        }

        function sortMessages() {
            const order = document.getElementById('sort').value;
            const container = document.getElementById('log-container');
            const cards = Array.from(container.querySelectorAll('.message-card'));
            
            cards.sort((a, b) => {
                const dateA = new Date(a.getAttribute('data-date'));
                const dateB = new Date(b.getAttribute('data-date'));
                return order === 'asc' ? dateA - dateB : dateB - dateA;
            });
            
            cards.forEach(card => container.appendChild(card));
        }

        function initResolved() {
            const ids = getResolvedIds();
            ids.forEach(id => {
                const card = document.getElementById('card-' + id);
                const checkbox = document.getElementById('check-' + id);
                if (card) card.classList.add('resolved');
                if (checkbox) checkbox.checked = true;
            });
            filterMessages();
        }

        document.addEventListener('DOMContentLoaded', () => {
            sortMessages();
            initResolved();
        });
    </script>
</head>
<body>
    <h1>Telegram Analysis Log</h1>
    <div class="controls">
        <div class="control-group">
            <label for="filter">Relevance:</label>
            <select id="filter" onchange="filterMessages()">
                <option value="all">All</option>
                <option value="relevant">Relevant Only</option>
                <option value="not-relevant">Not Relevant Only</option>
            </select>
        </div>
        <div class="control-group">
            <label for="analyzed-filter">Status:</label>
            <select id="analyzed-filter" onchange="filterMessages()">
                <option value="all">All (Null)</option>
                <option value="analyzed">Analyzed</option>
                <option value="non-analyzed">Non-Analyzed</option>
            </select>
        </div>
        <div class="control-group">
            <label for="sort">Date:</label>
            <select id="sort" onchange="sortMessages()">
                <option value="desc">Newest First</option>
                <option value="asc">Oldest First</option>
            </select>
        </div>
    </div>
    <div id="log-container">
`;
      fs.writeFileSync(this.htmlPath, htmlHeader);
    }
  }

  public logResult(result: AnalysisResult, msg: TelegramMessage) {
    // Use message date if available, otherwise fallback to current time
    const dateStr = msg.date ? String(msg.date).replace('T', ' ') : new Date().toISOString().replace('T', ' ').substring(0, 19);
    const relevantStr = result.isRelevant ? 'YES' : 'NO';

    // CSV
    const csvLine = [
      escapeCSV(dateStr),
      escapeCSV(msg.id),
      escapeCSV(relevantStr),
      escapeCSV(result.reason),
      escapeCSV(result.actionOutput)
    ].join(',') + '\n';
    fs.appendFileSync(this.logPath, csvLine);

    // HTML
    const relevantClass = result.isRelevant ? 'relevant' : 'not-relevant';
    
    // Convert WSL path to Windows path if necessary (e.g., /mnt/c/ -> C:/)
    let photoPath = msg.photo ? path.join(this.exportPath, msg.photo).replace(/\\/g, '/') : null;
    if (photoPath && photoPath.startsWith('/mnt/')) {
      photoPath = photoPath.replace(/^\/mnt\/([a-z])\//i, (match, drive) => `${drive.toUpperCase()}:/`);
    }

    const photoHtml = photoPath ? `
        <div class="photo-container">
            <img src="${escapeHTML(photoPath)}" class="photo" alt="Message ${msg.id} Photo">
        </div>` : '';

    const actionOutputHtml = result.actionOutput ? `
            <div class="action-output">${escapeHTML(result.actionOutput)}</div>` : '';

    const originalText = flattenTelegramText(msg.text);
    const originalTextHtml = originalText ? `
            <div class="original-text"><strong>Original:</strong> ${escapeHTML(originalText)}</div>` : '';

    const htmlSnippet = `
    <div class="message-card ${relevantClass}" data-date="${escapeHTML(dateStr)}" id="card-${msg.id}">
        <div class="card-header">
            <div>
                <span class="meta-id">ID: ${msg.id}</span>
                <span style="margin-left: 15px;">${dateStr}</span>
            </div>
            <label class="resolved-toggle">
                <input type="checkbox" id="check-${msg.id}" onchange="toggleResolved('${msg.id}')"> Mark as Read
            </label>
        </div>
        <div class="card-body">
            <span class="status-badge">${relevantStr}</span>
            <div class="reason-box"><strong>Reason:</strong> ${escapeHTML(result.reason)}</div>
            ${originalTextHtml}
            ${actionOutputHtml}
            ${photoHtml}
        </div>
    </div>
`;
    fs.appendFileSync(this.htmlPath, htmlSnippet);
  }
}
