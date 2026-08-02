import { useState, useRef, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bot, Send, ShieldCheck } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { askRupsa } from "@/lib/rupsa.functions";
import { toast } from "sonner";

type Msg = {
  role: "user" | "assistant";
  text: string;
  blocked?: boolean;
  citations?: string[];
};

const SUGGESTIONS = [
  "What is my balance?",
  "How much can I borrow?",
  "Tell me about Development Loans",
  "What are the withdrawal fees?",
  "How do I become a member?",
];

export function RupsaChat({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      text: "Hi! I'm Rupsa's AI Knowledge Assistant. Ask about your balance, loans, or Sacco policies.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = useServerFn(askRupsa);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(queryText?: string) {
    const q = (queryText || input).trim();
    if (!q || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: q }]);
    setBusy(true);
    try {
      const res = await ask({ data: { question: q } });
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: res.answer,
          blocked: res.blocked,
          citations: res.citations,
        },
      ]);
    } catch (e) {
      toast.error("Assistant is unavailable right now");
      setMessages((m) => [
        ...m,
        { role: "assistant", text: "Sorry, I couldn't reach the knowledge base." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b bg-primary text-primary-foreground p-4">
          <SheetTitle className="flex items-center gap-2 text-primary-foreground text-lg">
            <Bot className="size-5 text-accent" /> Ask Rupsa AI
          </SheetTitle>
          <div className="flex items-center gap-2 text-xs text-primary-foreground/70 mt-1">
            <ShieldCheck className="size-3.5 text-emerald-400" /> Rupsa Knowledge Base · Guardrails
            Active
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm shadow-2xs ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground rounded-br-none"
                    : m.blocked
                      ? "bg-destructive/10 text-destructive border border-destructive/20 rounded-bl-none"
                      : "bg-muted/70 border rounded-bl-none"
                }`}
              >
                {m.text}
              </div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                  <span className="font-semibold">Sources:</span>
                  {m.citations.map((c, idx) => (
                    <span
                      key={idx}
                      className="bg-secondary px-1.5 py-0.5 rounded border border-border"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
              <Bot className="size-4 animate-spin text-primary" /> Searching Knowledge Base…
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Suggestion Chips */}
        {messages.length < 5 && (
          <div className="px-3 py-2 border-t bg-muted/20 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => send(s)}
                disabled={busy}
                className="text-xs bg-background hover:bg-secondary border border-border rounded-full px-2.5 py-1 text-muted-foreground hover:text-foreground transition-colors text-left"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="border-t p-3 bg-card"
        >
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. What is my savings balance?"
              disabled={busy}
              className="text-xs sm:text-sm"
            />
            <Button
              type="submit"
              disabled={busy || !input.trim()}
              className="bg-accent text-accent-foreground hover:bg-accent/90 shrink-0"
            >
              <Send className="size-4" />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
