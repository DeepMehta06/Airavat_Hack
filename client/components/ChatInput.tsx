import { useState, useRef } from 'react';
import { Mic, MicOff, Paperclip, Send, X, Loader2 } from 'lucide-react';
import { transcribeAudio } from '@/services/groqWhisper';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (msg: { text: string; images: File[]; transcript?: string; inputType: 'text' | 'voice' | 'image' }) => void;
  isLoading: boolean;
  isOnline: boolean;
  disabled?: boolean;
}

export function ChatInput({ onSend, isLoading, isOnline, disabled }: ChatInputProps) {
  const [text, setText] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState<string | undefined>();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const canSend = (text.trim() || images.length > 0) && !isLoading && !disabled;
  const inputType = transcript ? 'voice' : images.length > 0 ? 'image' : 'text';

  const handleSend = () => {
    if (!canSend) return;
    onSend({ text: text.trim(), images, transcript, inputType });
    setText('');
    setImages([]);
    setTranscript(undefined);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 3);
    setImages(prev => [...prev, ...files].slice(0, 3));
    e.target.value = '';
  };

  const startRecording = async () => {
    if (!isOnline) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
    chunksRef.current = [];
    recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      setIsTranscribing(true);
      try {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const result = await transcribeAudio(blob, 'hi');
        setTranscript(result.text);
        setText(result.text);
        setTimeout(() => textareaRef.current?.focus(), 100);
      } catch { setText(''); }
      finally { setIsTranscribing(false); }
    };
    recorder.start();
    mediaRecorderRef.current = recorder;
    setIsRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  // Auto-resize textarea
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    if (transcript) setTranscript(undefined); // clear voice flag if user edits
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  return (
    <div className="border-t border-white/8 bg-emerald-950/80 backdrop-blur-sm p-3">
      {/* Image previews */}
      {images.length > 0 && (
        <div className="flex gap-2 mb-2">
          {images.map((img, i) => (
            <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-white/20">
              <img src={URL.createObjectURL(img)} alt="" className="w-full h-full object-cover" />
              <button onClick={() => setImages(prev => prev.filter((_, j) => j !== i))}
                className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/60 rounded-full flex items-center justify-center text-white hover:bg-red-500">
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Voice indicator */}
      {transcript && (
        <div className="flex items-center gap-2 mb-2 px-2 py-1.5 bg-emerald-600/15 border border-emerald-500/20 rounded-lg">
          <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
          <span className="text-emerald-300 text-xs truncate">Voice message: {transcript}</span>
          <button onClick={() => { setTranscript(undefined); setText(''); }} className="ml-auto text-white/30 hover:text-white/60">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        {/* Image attach */}
        <button onClick={() => fileInputRef.current?.click()} disabled={images.length >= 3 || disabled}
          className="p-2 text-white/40 hover:text-white/70 disabled:opacity-30 transition-colors shrink-0">
          <Paperclip className="w-5 h-5" />
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          placeholder={isOnline ? "Describe symptoms or ask a question..." : "Offline â€” voice disabled"}
          disabled={isLoading || disabled}
          rows={1}
          className="flex-1 bg-transparent text-white placeholder-white/30 text-sm resize-none focus:outline-none py-2 min-h-[36px] max-h-[120px]"
        />

        {/* Char count */}
        {text.length > 500 && (
          <span className="text-white/30 text-xs shrink-0">{text.length}</span>
        )}

        {/* Mic button */}
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={!isOnline || isTranscribing || disabled}
          title={!isOnline ? 'Voice needs internet' : isRecording ? 'Stop recording' : 'Record'}
          className={cn(
            "p-2 rounded-lg transition-all shrink-0",
            isRecording ? "bg-red-500 text-white animate-pulse" :
            isTranscribing ? "bg-white/10 text-white/50" :
            !isOnline ? "text-white/20 cursor-not-allowed" :
            "text-white/50 hover:text-white hover:bg-white/10"
          )}
        >
          {isTranscribing ? <Loader2 className="w-5 h-5 animate-spin" /> :
           !isOnline ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* Send */}
        <button
          onClick={handleSend}
          disabled={!canSend}
          className="p-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-lg transition-all shrink-0"
        >
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
}
