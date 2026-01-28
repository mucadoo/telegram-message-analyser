export async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Telegram text can be a string or an array of objects (entities).
 * Helper function to flatten it into one string.
 */
export function flattenTelegramText(text: any): string {
  if (text === null || text === undefined) return '';
  if (typeof text === 'string') {
    return text;
  }
  if (typeof text === 'object' && !Array.isArray(text) && text.text) {
    return String(text.text);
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
export function escapeCSV(val: any): string {
  if (val === null || val === undefined) return '""';
  const str = typeof val === "object" ? JSON.stringify(val, null, 2) : String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Helper to escape HTML values.
 */
export function escapeHTML(val: any): string {
  if (val === null || val === undefined) return '';
  const str = typeof val === "object" ? JSON.stringify(val, null, 2) : String(val);
  return str.replace(/[&<>"']/g, (m) => {
    const map: any = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return map[m] || m;
  });
}
