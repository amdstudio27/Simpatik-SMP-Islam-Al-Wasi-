import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, UserRound, RotateCcw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type ChatMessage = { role: 'user' | 'model'; text: string };

const suggestions = [
  'Bagaimana cara mengisi presensi siswa?',
  'Bagaimana membuat jurnal mengajar?',
  'Bagaimana menetapkan Guru Wali untuk siswa?',
  'Bagaimana mengelola data siswa di Master Data?',
];

export const QAPage: React.FC = () => {
  const { currentUser } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, sending]);

  const sendMessage = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || sending || question.length > 2000) return;
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: question }];
    setMessages(nextMessages);
    setInput('');
    setError('');
    setSending(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('simpatik-assistant', {
        body: { messages: nextMessages.slice(-12).map(({ role, text }) => ({ role, text })) },
      });
      if (invokeError) throw invokeError;
      const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
      if (!answer) throw new Error(data?.error || 'Admin SIMPATIK belum dapat memberikan jawaban.');
      setMessages(current => [...current, { role: 'model', text: answer }]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Koneksi ke Admin SIMPATIK gagal.';
      setError(message.includes('Failed to fetch') ? 'Koneksi terputus. Periksa internet, lalu coba lagi.' : message);
    } finally {
      setSending(false);
    }
  };

  const resetChat = () => {
    if (sending) return;
    setMessages([]);
    setError('');
    setInput('');
  };

  return (
    <section className="mx-auto flex min-h-[min(720px,calc(100dvh-190px))] max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D5EADB] bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-[#E5F1E9] bg-gradient-to-r from-[#F0FAF4] to-white px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#087F49] text-white"><Bot size={23}/></span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-slate-900">Admin SIMPATIK</h2>
            <p className="text-xs text-slate-500">Asisten AI penggunaan SIMPATIK Utama</p>
          </div>
        </div>
        <button type="button" onClick={resetChat} disabled={sending || messages.length === 0} aria-label="Mulai percakapan baru" title="Percakapan baru" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D5EADB] bg-white text-slate-500 transition hover:bg-[#F0FAF4] disabled:opacity-40"><RotateCcw size={16}/></button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto bg-[#FAFCFA] px-3 py-5 sm:px-5">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center sm:py-12">
            <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E3F7EC] text-[#087F49]"><Sparkles size={30}/></span>
            <h3 className="text-lg font-extrabold text-slate-900">Apa yang ingin Anda ketahui?</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Tanyakan cara menggunakan fitur SIMPATIK. Admin SIMPATIK akan menjelaskan berdasarkan alur aplikasi dan membatasi jawaban pada informasi yang dapat dipastikan.</p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {suggestions.map(item => <button key={item} type="button" onClick={() => void sendMessage(item)} disabled={sending} className="rounded-xl border border-[#D5EADB] bg-white px-3 py-3 text-left text-xs font-semibold leading-5 text-slate-700 transition hover:border-[#8AC9A5] hover:bg-[#F2FAF5] disabled:opacity-50">{item}</button>)}
            </div>
          </div>
        ) : messages.map((message, index) => (
          <div key={index} className={`flex items-start gap-2.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'model' && <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><Bot size={17}/></span>}
            <div className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm sm:max-w-[80%] ${message.role === 'user' ? 'rounded-tr-md bg-[#087F49] text-white' : 'rounded-tl-md border border-[#E5F1E9] bg-white text-slate-700'}`}>{message.text}</div>
            {message.role === 'user' && <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600"><UserRound size={17}/></span>}
          </div>
        ))}
        {sending && <div className="flex items-start gap-2.5"><span className="mt-1 flex h-8 w-8 items-center justify-center rounded-xl bg-[#E3F7EC] text-[#087F49]"><Bot size={17}/></span><div className="rounded-2xl rounded-tl-md border border-[#E5F1E9] bg-white px-4 py-3 text-sm text-slate-500">Admin SIMPATIK sedang menyiapkan jawaban…</div></div>}
        <div ref={endRef}/>
      </div>

      {error && <div role="alert" className="mx-3 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 sm:mx-5">{error}</div>}
      <form onSubmit={event => { event.preventDefault(); void sendMessage(input); }} className="border-t border-[#E5F1E9] bg-white p-3 sm:p-4">
        <div className="flex items-end gap-2 rounded-2xl border border-[#CFE5D6] bg-[#FAFCFA] p-2 focus-within:border-[#63B88A] focus-within:ring-2 focus-within:ring-[#E3F7EC]">
          <textarea value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage(input); } }} rows={1} maxLength={2000} placeholder="Tulis pertanyaan tentang SIMPATIK…" aria-label="Pertanyaan untuk Admin SIMPATIK" className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400" />
          <button type="submit" disabled={sending || !input.trim()} aria-label="Kirim pertanyaan" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#087F49] text-white transition hover:bg-[#06683B] disabled:cursor-not-allowed disabled:opacity-40"><Send size={17}/></button>
        </div>
        <p className="mt-2 px-1 text-[10px] leading-4 text-slate-400">Jawaban AI dapat keliru. Jangan kirim kata sandi, token, atau data pribadi siswa.</p>
      </form>
    </section>
  );
};
