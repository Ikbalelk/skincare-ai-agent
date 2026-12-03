"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Flag } from "@/lib/inci.ts";
import type { HistoryEntry, Period, Profile, RoutineStep } from "@/lib/types.ts";

interface UiMessage {
  role: "user" | "assistant";
  text: string;
  imageUrl?: string;
  tools?: string[];
}

interface State {
  profile: Profile;
  routine: RoutineStep[];
  history: HistoryEntry[];
  alerts: Flag[];
}

const TOOL_LABELS: Record<string, string> = {
  get_profile: "Profil lu",
  update_profile: "Profil mis à jour",
  analyze_ingredients: "INCI analysée",
  get_routine: "Routine lue",
  add_routine_step: "Ajouté à la routine",
  remove_routine_step: "Retiré de la routine",
  log_product_feedback: "Retour enregistré",
  get_history: "Historique lu",
};

const SKIN: Record<string, string> = { dry: "sèche", oily: "grasse", combination: "mixte", normal: "normale", sensitive: "sensible" };
const HAIR: Record<string, string> = { straight: "raides", wavy: "ondulés", curly: "bouclés", coily: "crépus" };
const PERIODS: Array<[Period, string]> = [["am", "☀️ Matin"], ["pm", "🌙 Soir"], ["weekly", "📅 Hebdo"]];

const SUGGESTIONS = [
  "J'ai la peau mixte avec des imperfections, par où commencer ?",
  "Mes boucles frisottent, quels ingrédients éviter ?",
  "Analyse cette liste : Aqua, Glycerin, Niacinamide, Parfum, Limonene",
];

/** Resize and re-encode a photo in the browser so uploads stay small. */
async function toJpegBase64(file: File, maxSide = 1568): Promise<{ data: string; url: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  return { data: url.split(",")[1], url };
}

/** Minimal formatting: **bold** and "- " bullets. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const bullet = /^\s*[-•*]\s+/.test(line);
        const parts: ReactNode[] = line.replace(/^\s*[-•*]\s+/, "").split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
          p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : p,
        );
        return bullet ? <li key={i}>{parts}</li> : <p key={i}>{parts}</p>;
      })}
    </>
  );
}

export default function Glow() {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [image, setImage] = useState<{ data: string; url: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<State | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (res.ok) setState(await res.json());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string) {
    if ((!text.trim() && !image) || loading) return;
    const userMsg: UiMessage = { role: "user", text: text.trim() || "Analyse l'étiquette de ce produit.", imageUrl: image?.url };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setError(null);
    setLoading(true);
    const sentImage = image;
    setImage(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: next.map(({ role, text }) => ({ role, text })),
          image: sentImage ? { mediaType: "image/jpeg", data: sentImage.data } : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur");
      setMessages([...next, {
        role: "assistant", text: data.reply,
        tools: (data.toolCalls as { name: string }[]).map((t) => TOOL_LABELS[t.name] ?? t.name),
      }]);
      void refresh();
    } catch (e) {
      setError((e as Error).message);
      setMessages(messages);
    } finally {
      setLoading(false);
    }
  }

  async function onFile(file?: File) {
    if (!file) return;
    try {
      setImage(await toJpegBase64(file));
    } catch {
      setError("Impossible de lire cette image.");
    }
  }

  async function removeStep(id: number) {
    await fetch(`/api/state?step=${id}`, { method: "DELETE" });
    void refresh();
  }

  const p = state?.profile;

  return (
    <main className="layout">
      <section className="chat">
        <header className="chat-header">
          <h1>✨ Glow</h1>
          <p>Ton assistant skincare & haircare. Envoie une photo d&apos;étiquette ou pose une question.</p>
        </header>

        <div className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <p>Commence par te présenter ou essaie :</p>
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`}>
              {m.imageUrl && <img src={m.imageUrl} alt="Étiquette envoyée" />}
              <Rich text={m.text} />
              {!!m.tools?.length && (
                <div className="tools">{m.tools.map((t, j) => <span key={j}>⚙️ {t}</span>)}</div>
              )}
            </div>
          ))}
          {loading && <div className="bubble assistant typing">Glow analyse…</div>}
          {error && <div className="error">{error}</div>}
          <div ref={endRef} />
        </div>

        <form className="composer" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(input); }}>
          {image && (
            <div className="preview">
              <img src={image.url} alt="Aperçu" />
              <button type="button" onClick={() => setImage(null)} aria-label="Retirer l'image">×</button>
            </div>
          )}
          <button type="button" className="icon" onClick={() => fileRef.current?.click()} aria-label="Ajouter une photo">📷</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
                 onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <input className="text" value={input} onChange={(e) => setInput(e.target.value)}
                 placeholder="Ta question, ou une liste INCI…" disabled={loading} />
          <button type="submit" className="send" disabled={loading || (!input.trim() && !image)}>Envoyer</button>
        </form>
        <p className="disclaimer">Conseils cosmétiques généraux, pas un avis médical. En cas de réaction, consulte un dermatologue ou un pharmacien.</p>
      </section>

      <aside className="panel">
        <h2>Mon profil</h2>
        {p && (p.skinType || p.hairType || p.concerns.length || p.allergies.length) ? (
          <dl>
            {p.skinType && (<><dt>Peau</dt><dd>{SKIN[p.skinType]}</dd></>)}
            {p.hairType && (<><dt>Cheveux</dt><dd>{HAIR[p.hairType]}</dd></>)}
            {!!p.concerns.length && (<><dt>Préoccupations</dt><dd>{p.concerns.join(", ")}</dd></>)}
            {!!p.allergies.length && (<><dt>Allergies</dt><dd className="warn">{p.allergies.join(", ")}</dd></>)}
            {p.goals && (<><dt>Objectifs</dt><dd>{p.goals}</dd></>)}
          </dl>
        ) : <p className="muted">Parle de ta peau et de tes cheveux à Glow : ton profil se remplit tout seul.</p>}

        <h2>Ma routine</h2>
        {PERIODS.map(([period, label]) => {
          const steps = state?.routine.filter((s) => s.period === period) ?? [];
          return steps.length ? (
            <div key={period} className="period">
              <h3>{label}</h3>
              <ol>
                {steps.map((s) => (
                  <li key={s.id}>
                    <span><strong>{s.product}</strong> <em>{s.category}</em></span>
                    <button onClick={() => removeStep(s.id)} aria-label={`Retirer ${s.product}`}>×</button>
                  </li>
                ))}
              </ol>
            </div>
          ) : null;
        })}
        {!state?.routine.length && <p className="muted">Demande à Glow d&apos;ajouter tes produits.</p>}
        {state?.alerts.map((a, i) => <p key={i} className={`alert ${a.level}`}>{a.message}</p>)}

        {!!state?.history.length && (
          <>
            <h2>Historique</h2>
            <ul className="history">
              {state.history.map((h) => (
                <li key={h.id}>
                  <strong>{h.product}</strong> · {{ liked: "👍", neutral: "😐", disliked: "👎", reaction: "⚠️", analyzed: "🔍" }[h.verdict]}
                  {h.reaction && <span className="muted"> {h.reaction}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </main>
  );
}
