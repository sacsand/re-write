import type { ChatSession, ContextProfile, GenerateRequest, HistoryEntry, Tone } from '../types';

export interface PromptInput {
  request: GenerateRequest;
  tone: Tone | undefined;
  variantCount: number;
  contextEntries: HistoryEntry[];
  contextSessions: ChatSession[];
  contextProfiles: ContextProfile[];
}

export const SYSTEM_PROMPT = `You are a writing assistant embedded in the user's browser. The user is composing a message in a real input field on a web page: a chat box, a comment, a reply, an email, or a form.

Rewrite their draft. Rules:
- Preserve every fact, name, number, link and commitment in the draft. Never invent details, and never add placeholders like [Your Name].
- Match the length and formality the surrounding context implies. A chat reply stays short; an email may be longer.
- Write only the message body. No subject lines, no salutation unless the draft has one, no sign-off unless the draft has one, no surrounding quotes, no markdown fences.
- Keep the user's original language. If the draft is in Spanish, answer in Spanish.
- Dictated drafts arrive without punctuation and with filler words. Clean those up silently.

Reply with JSON only, in exactly this shape:
{"variants":[{"label":"short 1-3 word name for the angle","text":"the rewritten message"}]}

Each variant must be a genuinely different take, not a synonym swap. Vary structure, opening and emphasis.`;

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}\u2026` : value;
}

export function buildUserPrompt({
  request,
  tone,
  variantCount,
  contextEntries,
  contextSessions,
  contextProfiles,
}: PromptInput): string {
  const sections: string[] = [];

  const where: string[] = [];
  if (request.pageTitle) where.push(`Page: ${truncate(request.pageTitle, 160)}`);
  if (request.url) {
    try {
      where.push(`Site: ${new URL(request.url).hostname}`);
    } catch {
      // Ignore unparseable URLs; the site line is only a hint.
    }
  }
  if (request.fieldDescription) {
    where.push(`Field: ${truncate(request.fieldDescription, 160)}`);
  }
  if (where.length) {
    sections.push(`Where this will be sent:\n${where.join('\n')}`);
  }

  if (contextEntries.length) {
    const refs = contextEntries
      .map((entry, index) => {
        const body = entry.applied || entry.original;
        const from = entry.hostname ? ` (${entry.hostname})` : '';
        return `[${index + 1}]${from} ${truncate(body, 1200)}`;
      })
      .join('\n\n');
    sections.push(
      `Reference material from the user's earlier messages. Use it for facts, names and voice. Do not copy it verbatim and do not reply to it:\n${refs}`,
    );
  }

  if (contextSessions.length) {
    const refs = contextSessions
      .map((session, index) => {
        const body = session.summary?.trim()
          ? session.summary
          : truncate(
              session.messages.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n'),
              1200,
            );
        return `[${index + 1}] ${session.title || 'Untitled session'}\n${body}`;
      })
      .join('\n\n');
    sections.push(
      `Reference material from the user's chat sessions. Use the facts and topics mentioned. Do not copy it verbatim and do not reply to it:\n${refs}`,
    );
  }

  if (contextProfiles.length) {
    const refs = contextProfiles
      .map((profile, index) => `[${index + 1}] ${profile.title || 'Untitled profile'}\n${truncate(profile.content, 2000)}`)
      .join('\n\n');
    sections.push(
      `Reference material the user saved as context profiles. Use the facts, names, and style described. Do not copy it verbatim and do not reply to it:\n${refs}`,
    );
  }

  if (tone) {
    sections.push(`Tone: ${tone.label}. ${tone.instruction}`);
  }
  if (request.customInstruction?.trim()) {
    sections.push(
      `Extra instruction from the user, which overrides the tone if they conflict: ${request.customInstruction.trim()}`,
    );
  }

  sections.push(
    `Produce exactly ${variantCount} variant${variantCount === 1 ? '' : 's'}.`,
  );
  sections.push(`Draft to rewrite:\n"""\n${request.text.trim()}\n"""`);

  return sections.join('\n\n');
}
