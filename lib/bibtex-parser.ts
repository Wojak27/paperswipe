export interface BibEntry {
  key: string;
  type: string;
  doi?: string;
  title?: string;
  author?: string;
  year?: string;
}

/**
 * Parse a BibTeX file and extract entries with DOI, title, author, year.
 * Lightweight parser — no external dependencies.
 */
export function parseBibTeX(content: string): BibEntry[] {
  const entries: BibEntry[] = [];

  // Match each @type{key, ... } block
  // We need to handle nested braces, so we parse character by character
  const entryStarts = [...content.matchAll(/@(\w+)\s*\{/g)];

  for (const match of entryStarts) {
    const type = match[1].toLowerCase();
    // Skip @string, @preamble, @comment
    if (type === 'string' || type === 'preamble' || type === 'comment') continue;

    const startIdx = match.index! + match[0].length;
    // Find the matching closing brace by counting depth
    let depth = 1;
    let endIdx = startIdx;
    for (let i = startIdx; i < content.length && depth > 0; i++) {
      if (content[i] === '{') depth++;
      else if (content[i] === '}') depth--;
      endIdx = i;
    }

    const body = content.slice(startIdx, endIdx);

    // Extract citation key (everything before the first comma)
    const commaIdx = body.indexOf(',');
    if (commaIdx === -1) continue;

    const key = body.slice(0, commaIdx).trim();
    const fieldsStr = body.slice(commaIdx + 1);

    const fields = parseFields(fieldsStr);

    entries.push({
      key,
      type,
      doi: fields.doi,
      title: fields.title ? stripLaTeX(fields.title) : undefined,
      author: fields.author,
      year: fields.year || fields.date?.slice(0, 4),
    });
  }

  return entries;
}

/**
 * Parse BibTeX field = value pairs from the body of an entry.
 */
function parseFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let pos = 0;

  while (pos < body.length) {
    // Skip whitespace and commas
    while (pos < body.length && /[\s,]/.test(body[pos])) pos++;
    if (pos >= body.length) break;

    // Read field name
    const nameStart = pos;
    while (pos < body.length && body[pos] !== '=' && !/[\s,}]/.test(body[pos])) pos++;
    const name = body.slice(nameStart, pos).trim().toLowerCase();
    if (!name) break;

    // Skip whitespace and =
    while (pos < body.length && /\s/.test(body[pos])) pos++;
    if (pos >= body.length || body[pos] !== '=') continue;
    pos++; // skip =
    while (pos < body.length && /\s/.test(body[pos])) pos++;
    if (pos >= body.length) break;

    // Read value (brace-delimited, quote-delimited, or bare word/number)
    let value = '';
    if (body[pos] === '{') {
      pos++; // skip opening brace
      let depth = 1;
      const valStart = pos;
      while (pos < body.length && depth > 0) {
        if (body[pos] === '{') depth++;
        else if (body[pos] === '}') depth--;
        if (depth > 0) pos++;
      }
      value = body.slice(valStart, pos);
      pos++; // skip closing brace
    } else if (body[pos] === '"') {
      pos++; // skip opening quote
      const valStart = pos;
      // Handle nested braces inside quotes
      while (pos < body.length && body[pos] !== '"') {
        if (body[pos] === '{') {
          // skip brace group
          let d = 1;
          pos++;
          while (pos < body.length && d > 0) {
            if (body[pos] === '{') d++;
            else if (body[pos] === '}') d--;
            pos++;
          }
        } else {
          pos++;
        }
      }
      value = body.slice(valStart, pos);
      pos++; // skip closing quote
    } else {
      // Bare value (number or string reference)
      const valStart = pos;
      while (pos < body.length && body[pos] !== ',' && body[pos] !== '}' && !/\s/.test(body[pos])) pos++;
      value = body.slice(valStart, pos);
    }

    // Strip outer braces from value (e.g., {{Double Braced Title}})
    value = value.replace(/^\{([\s\S]*)\}$/, '$1');

    if (name && value) {
      fields[name] = value.trim();
    }
  }

  return fields;
}

/**
 * Strip common LaTeX commands and braces from a string.
 */
function stripLaTeX(text: string): string {
  return text
    // Remove LaTeX accent commands: \'{e} → e, \"{o} → o, etc.
    .replace(/\\[`'^"~=.uvHtcdb]\{(\w)\}/g, '$1')
    .replace(/\\[`'^"~=.uvHtcdb](\w)/g, '$1')
    // Remove \textbf{...}, \textit{...}, \emph{...}
    .replace(/\\(?:textbf|textit|emph)\{([^}]*)\}/g, '$1')
    // Remove remaining braces
    .replace(/[{}]/g, '')
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim();
}
