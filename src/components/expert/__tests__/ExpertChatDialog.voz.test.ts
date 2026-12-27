import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('chat do especialista: pergunta feita por voz', () => {
  it('o diálogo repassa o setter real para a barra de digitação', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/expert/ExpertChatDialog.tsx'),
      'utf8',
    );
    expect(source).toContain('setIsFromVoice={chat.setIsFromVoice}');
  });
});
