import { useEffect } from 'react';
import { speak, stopSpeaking, useLocalVoice } from '../lib/speech';
import { SubButton } from './BigButton';

/** 画面の文章を読み上げる。端末の中に日本語の声がないときは出さない */
export function SpeakButton({ text }: { text: string }) {
  const voice = useLocalVoice();
  useEffect(() => stopSpeaking, []);
  if (!voice) return null;
  return (
    <SubButton onClick={() => speak(text, voice)} sx={{ minHeight: 56, whiteSpace: 'nowrap' }}>
      🔊 よんで
    </SubButton>
  );
}
