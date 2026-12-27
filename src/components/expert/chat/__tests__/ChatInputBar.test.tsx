import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChatInputBar } from '../ChatInputBar';

const renderBar = (props: { input: string; isLoading: boolean }) => {
  const onSend = vi.fn();
  const onStop = vi.fn();
  render(
    <ChatInputBar
      {...props}
      setInput={vi.fn()}
      inputRef={createRef<HTMLTextAreaElement>()}
      isFromVoiceRef={createRef<boolean>()}
      onKeyDown={vi.fn()}
      onSend={onSend}
      onStopGenerating={onStop}
      setIsFromVoice={vi.fn()}
    />,
  );
  return { onSend, onStop };
};

describe('ChatInputBar', () => {
  it('sem texto oferece voz e não envia', () => {
    renderBar({ input: '', isLoading: false });

    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Entrada por voz' })).toBeInTheDocument();
  });

  it('com texto envia', () => {
    const { onSend } = renderBar({ input: 'oi', isLoading: false });

    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('enquanto responde, trava o campo e oferece parar', () => {
    const { onStop } = renderBar({ input: 'oi', isLoading: true });

    expect(screen.getByRole('textbox')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Parar de gerar' }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
