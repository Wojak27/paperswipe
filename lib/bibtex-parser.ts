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
      doi: fields.doi ? normalizeDoi(fields.doi) : undefined,
      title: fields.title ? stripLaTeX(fields.title) : undefined,
      author: fields.author ? stripLaTeX(fields.author) : undefined,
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

/** "https://doi.org/10.1/x", "doi:10.1/x" -> "10.1/x" */
function normalizeDoi(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
}

// LaTeX accent command -> Unicode combining mark.
const SYMBOL_ACCENTS: Record<string, string> = {
  '`': '̀',
  "'": '́',
  '^': '̂',
  '"': '̈',
  '~': '̃',
  '=': '̄',
  '.': '̇',
};
const LETTER_ACCENTS: Record<string, string> = {
  u: '̆',
  v: '̌',
  H: '̋',
  c: '̧',
  d: '̣',
  b: '̱',
  k: '̨',
  r: '̊',
};

/**
 * Turn LaTeX markup into plain text: accents become the real characters,
 * formatting commands are unwrapped, braces and math delimiters are dropped.
 */
function stripLaTeX(text: string): string {
  return (
    text
      // Symbol accents: \"o, \"{o}, {\"o}, \'e ...
      .replace(/\\([`'^"~=.])\s*\{?([A-Za-z])\}?/g, (_m, accent: string, letter: string) =>
        (letter + SYMBOL_ACCENTS[accent]).normalize('NFC'),
      )
      // Letter accents need braces or a space (\c{c}, \H o); otherwise "\c" would
      // also match the start of "\cite" and "\u" the start of "\underline".
      .replace(/\\([uvHcdbkr])(?:\{([A-Za-z])\}|\s+([A-Za-z])\b)/g, (_m, accent: string, a?: string, b?: string) =>
        ((a || b) + LETTER_ACCENTS[accent]).normalize('NFC'),
      )
      // Special letters
      .replace(/\\ss\b\s*/g, 'ß')
      .replace(/\\o\b\s*/g, 'ø')
      .replace(/\\O\b\s*/g, 'Ø')
      .replace(/\\ae\b\s*/g, 'æ')
      .replace(/\\AE\b\s*/g, 'Æ')
      .replace(/\\aa\b\s*/g, 'å')
      .replace(/\\AA\b\s*/g, 'Å')
      .replace(/\\l\b\s*/g, 'ł')
      .replace(/\\L\b\s*/g, 'Ł')
      // Escaped characters: \& \% \_ \# \$ and "\ " (control space)
      .replace(/\\([&%_#$ ])/g, '$1')
      // Any other command (\textbf{x}, \emph{x}, \beta, \LaTeX): keep the argument
      // or the name, drop the backslash.
      .replace(/\\([A-Za-z]+)\s*(?=\{)/g, '')
      .replace(/\\([A-Za-z]+)/g, '$1')
      // Remove remaining braces and math delimiters
      .replace(/[{}$]/g, '')
      // Collapse whitespace
      .replace(/\s+/g, ' ')
      .trim()
  );
}
