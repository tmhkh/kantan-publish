import { useSyncExternalStore } from 'react';

const synth = (): SpeechSynthesis | null =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

/** 端末の中で合成できる日本語の声だけを使う。それ以外の声は文章を外部へ送ることがある */
function localVoice(): SpeechSynthesisVoice | null {
  return (
    synth()
      ?.getVoices()
      .find((v) => v.lang.startsWith('ja') && v.localService) ?? null
  );
}

function subscribe(onChange: () => void): () => void {
  const target = synth();
  target?.addEventListener('voiceschanged', onChange);
  return () => target?.removeEventListener('voiceschanged', onChange);
}

export function useLocalVoice(): SpeechSynthesisVoice | null {
  return useSyncExternalStore(subscribe, localVoice, () => null);
}

export function speak(text: string, voice: SpeechSynthesisVoice): void {
  const target = synth();
  if (!target) return;
  target.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = 'ja-JP';
  utterance.rate = 0.9;
  target.speak(utterance);
}

export function stopSpeaking(): void {
  synth()?.cancel();
}
