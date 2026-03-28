export interface CanvasMentionMatch {
  end: number;
  id: string;
  label: string;
  raw: string;
  start: number;
}

export interface CanvasMentionQuery {
  query: string;
  start: number;
}

const mentionRegex = /@\[([^\]]+)\]\(node:([^)]+)\)/g;

export const findCanvasMentions = (value: string) => {
  const matches: CanvasMentionMatch[] = [];

  for (const match of value.matchAll(mentionRegex)) {
    const raw = match[0];
    const label = match[1];
    const id = match[2];
    const start = match.index ?? 0;

    matches.push({
      end: start + raw.length,
      id,
      label,
      raw,
      start,
    });
  }

  return matches;
};

export const findCanvasMentionQuery = (value: string, caretIndex: number) => {
  const safeCaretIndex = Math.max(0, Math.min(caretIndex, value.length));
  const beforeCaret = value.slice(0, safeCaretIndex);
  const atIndex = beforeCaret.lastIndexOf('@');

  if (atIndex < 0) {
    return null;
  }

  const prefix = beforeCaret.slice(atIndex + 1);
  const previousCharacter = atIndex > 0 ? beforeCaret[atIndex - 1] : ' ';

  if (
    !/\s/.test(previousCharacter) &&
    previousCharacter !== '(' &&
    previousCharacter !== '[' &&
    previousCharacter !== '{'
  ) {
    return null;
  }

  if (prefix.includes('\n') || /\s/.test(prefix) || prefix.startsWith('[')) {
    return null;
  }

  return {
    query: prefix,
    start: atIndex,
  } satisfies CanvasMentionQuery;
};

export const insertCanvasMention = ({
  id,
  label,
  query,
  value,
}: {
  id: string;
  label: string;
  query: CanvasMentionQuery;
  value: string;
}) => {
  const mentionToken = `@[${label}](node:${id}) `;
  const nextValue = `${value.slice(0, query.start)}${mentionToken}${value.slice(query.start + query.query.length + 1)}`;

  return {
    caretIndex: query.start + mentionToken.length,
    value: nextValue,
  };
};
