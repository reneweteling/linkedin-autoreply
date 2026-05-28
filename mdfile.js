import fs from 'fs/promises';

const MD_PATH = new URL('./messages.md', import.meta.url).pathname;

export async function writeMarkdown(conversations) {
  const stamp = new Date().toLocaleString('nl-NL');
  let out = `# LinkedIn berichten\n\n`;
  out += `> Opgehaald: ${stamp}\n>\n`;
  out += `> Vul per gesprek een antwoord in onder **### Antwoord:**. Laat leeg om over te slaan.\n`;
  out += `> Wijzig de \`<!-- convo:... -->\` regels NIET, die koppelen het antwoord aan de juiste conversatie.\n\n`;
  out += `---\n\n`;

  for (const c of conversations) {
    const thread = c.threadId ? ` thread:${c.threadId}` : '';
    out += `<!-- convo:${c.index}${thread} -->\n`;
    out += `## ${c.name}${c.unread ? ' 🔵' : ''}\n\n`;
    out += `**Gesprek:**\n\n`;
    for (const m of c.messages) {
      const who = m.sender || '(onbekend)';
      out += `- **${who}:** ${m.body.replace(/\n/g, ' ')}\n`;
    }
    out += `\n### Antwoord:\n\n\n`;
    out += `---\n\n`;
  }

  await fs.writeFile(MD_PATH, out, 'utf-8');
  return MD_PATH;
}

// Parset messages.md terug naar { index, threadId, name, reply } per gesprek.
export async function parseMarkdown() {
  const raw = await fs.readFile(MD_PATH, 'utf-8');
  // Capture groups: index, optional threadId
  const re = /<!-- convo:(\d+)(?:\s+thread:([^\s]+))?\s*-->/g;
  const parts = raw.split(re).slice(1);
  // Per gesprek: [idx, threadId|undef, body]
  const results = [];
  for (let i = 0; i < parts.length; i += 3) {
    const index = parseInt(parts[i], 10);
    const threadId = parts[i + 1] || null;
    const body = parts[i + 2] || '';
    const nameMatch = body.match(/^##\s+(.+?)(?:\s+🔵)?\s*$/m);
    const name = nameMatch ? nameMatch[1].trim() : `#${index}`;
    // Match alles tussen "### Antwoord:" en de regel "---". Belangrijk: we vereisen
    // expliciet een terminator op een eigen regel, anders slokt de lazy match de
    // "---" zelf op bij een leeg antwoord (en zou die als bericht verstuurd worden).
    const ansMatch = body.match(/###\s+Antwoord:[ \t]*\n([\s\S]*?)\n---(?:\s|$)/);
    const reply = ansMatch ? ansMatch[1].trim() : '';
    results.push({ index, threadId, name, reply });
  }
  return results;
}

export { MD_PATH };
