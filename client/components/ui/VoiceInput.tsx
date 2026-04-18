import { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Loader2, Check, X } from 'lucide-react';
import { TranscriptResult, transcribeAudio, WhisperLanguage } from '@/services/groqWhisper';
import { cn } from '@/lib/utils';

interface VoiceInputProps {
  onTranscript: (text: string) => void;
  onTranscriptionResult?: (result: TranscriptResult) => void;
  language?: WhisperLanguage;
  isOnline: boolean;
  fieldLabel?: string;
  className?: string;
}

type VoiceState = 'idle' | 'recording' | 'processing' | 'done' | 'error';

const LANG_OPTIONS: { code: WhisperLanguage; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हि' },
  { code: 'mr', label: 'मर' },
];

export function VoiceInput({ onTranscript, onTranscriptionResult, isOnline, fieldLabel, className }: VoiceInputProps) {
  const [state, setState] = useState<VoiceState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [language, setLanguage] = useState<WhisperLanguage>(() => {
    return (localStorage.getItem('rhim_voice_lang') as WhisperLanguage) ?? 'hi';
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const setLang = (lang: WhisperLanguage) => {
    setLanguage(lang);
    localStorage.setItem('rhim_voice_lang', lang);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setState('processing');
        try {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          const result = await transcribeAudio(blob, language);
          onTranscript(result.text);
          onTranscriptionResult?.(result);
          setState('done');
          setTimeout(() => setState('idle'), 1500);
        } catch {
          setState('error');
          setErrorMsg('Transcription failed. Try again.');
          setTimeout(() => setState('idle'), 2500);
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setState('recording');
    } catch {
      setState('error');
      setErrorMsg('Microphone access denied.');
      setTimeout(() => setState('idle'), 2500);
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
  };

  const handleClick = () => {
    if (!isOnline) return;
    if (state === 'recording') stopRecording();
    else if (state === 'idle') startRecording();
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => { mediaRecorderRef.current?.stop(); };
  }, []);

  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      {/* Language tabs — only in idle/recording */}
      {(state === 'idle' || state === 'recording') && (
        <div className="flex gap-0.5 bg-white/5 rounded-md p-0.5">
          {LANG_OPTIONS.map(l => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              className={cn(
                'px-2 py-0.5 text-[10px] font-bold rounded transition-colors',
                language === l.code
                  ? 'bg-emerald-600 text-white'
                  : 'text-white/40 hover:text-white/70'
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}

      {/* Mic button */}
      <div className="relative flex items-center justify-center">
        {state === 'recording' && (
          <span className="absolute inset-0 rounded-full bg-red-500/30 animate-ping" />
        )}
        <button
          type="button"
          onClick={handleClick}
          disabled={!isOnline || state === 'processing'}
          title={
            !isOnline ? 'Voice input needs internet' :
            state === 'recording' ? 'Tap to stop' : 
            fieldLabel ? `Record: ${fieldLabel}` : 'Tap to speak'
          }
          className={cn(
            'relative z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all',
            !isOnline
              ? 'bg-white/5 text-white/20 cursor-not-allowed'
              : state === 'recording'
              ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
              : state === 'done'
              ? 'bg-emerald-500 text-white'
              : state === 'error'
              ? 'bg-red-500/20 text-red-400'
              : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/40'
          )}
        >
          {state === 'processing' ? <Loader2 className="w-4 h-4 animate-spin" /> :
           state === 'done'       ? <Check className="w-4 h-4" /> :
           state === 'error'      ? <X className="w-4 h-4" /> :
           !isOnline              ? <MicOff className="w-4 h-4" /> :
                                    <Mic className="w-4 h-4" />}
        </button>
      </div>

      {/* Status text */}
      {state === 'recording' && (
        <span className="text-[10px] text-red-400 font-semibold animate-pulse">Recording...</span>
      )}
      {state === 'processing' && (
        <span className="text-[10px] text-white/50">Processing...</span>
      )}
      {state === 'error' && (
        <span className="text-[10px] text-red-400">{errorMsg}</span>
      )}
    </div>
  );
}
