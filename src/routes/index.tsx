import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ShieldCheck, Wallet, Bot, TrendingUp, Lock, FileText } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Rupsa Sacco — Smart, Secure Member Services" },
      {
        name: "description",
        content:
          "Rupsa Sacco members access balances, loans and support instantly through a secure AI assistant backed by AWS Bedrock.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground font-bold">
              R
            </div>
            <div className="font-semibold tracking-tight">Rupsa Sacco</div>
          </div>
          <nav className="flex items-center gap-2">
            <Button asChild variant="ghost" className="text-primary-foreground hover:bg-primary/70">
              <Link to="/auth">Sign in</Link>
            </Button>
            <Button asChild className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/auth" search={{ mode: "signup" }}>
                Open account
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="mb-3 inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-medium text-accent-foreground">
              Regulated by SASRA
            </p>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              Smarter savings. Safer loans. <span className="text-accent">Answers in seconds.</span>
            </h1>
            <p className="mt-4 max-w-lg text-muted-foreground">
              Rupsa Smart Chatbot System combines a secure SACCO management platform with an AWS
              Bedrock-powered assistant so members and staff get accurate answers instantly — from
              balances to loan status to Sacco policies.
            </p>
            <div className="mt-6 flex gap-3">
              <Button
                asChild
                size="lg"
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <Link to="/auth" search={{ mode: "signup" }}>
                  Become a member
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/auth">Member sign in</Link>
              </Button>
            </div>
          </div>

          <Card className="border-none bg-primary p-8 text-primary-foreground shadow-xl">
            <div className="flex items-center gap-3">
              <Bot className="size-6 text-accent" />
              <div className="text-sm text-primary-foreground/70">Ask Rupsa</div>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-lg bg-primary/60 p-3">What is my savings balance?</div>
              <div className="rounded-lg bg-accent/20 p-3">
                Hi Jane — your savings balance is <b>KSh 42,300</b>. Next repayment on your
                development loan is <b>KSh 3,750 on Aug 1</b>.
              </div>
              <div className="rounded-lg bg-primary/60 p-3">
                How do I apply for asset financing?
              </div>
              <div className="rounded-lg bg-accent/20 p-3">
                Members with 6+ months of consistent savings can apply. I can start the application
                for you.
              </div>
            </div>
            <p className="mt-4 text-xs text-primary-foreground/60">
              Guarded by AWS Bedrock Guardrails. Never shares another member's data.
            </p>
          </Card>
        </div>
      </section>

      <section className="border-y bg-secondary/40">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Fraud prevention",
              body: "Every transaction is logged, and unusual withdrawals raise fraud flags automatically.",
            },
            {
              icon: Wallet,
              title: "Real transactions",
              body: "Deposits, withdrawals, loan disbursements, and repayments — tracked, never lost.",
            },
            {
              icon: Bot,
              title: "AI assistant",
              body: "AWS Bedrock Knowledge Base answers Sacco questions using approved policy documents only.",
            },
            {
              icon: Lock,
              title: "Encrypted access",
              body: "Multi-factor authentication and role-based access for admins, staff and members.",
            },
            {
              icon: TrendingUp,
              title: "Live reporting",
              body: "Savings totals, loan portfolios and transaction volumes at a glance.",
            },
            {
              icon: FileText,
              title: "Audit trail",
              body: "Every sensitive action is timestamped and attributable — no more paper receipts.",
            },
          ].map((f) => (
            <Card key={f.title} className="p-6">
              <f.icon className="size-6 text-accent" />
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </Card>
          ))}
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-8 text-sm text-muted-foreground md:flex-row">
          <div>© {new Date().getFullYear()} Rupsa Sacco. Regulated by SASRA.</div>
          <div>Formerly Ruiru PCEA Sacco.</div>
        </div>
      </footer>
    </div>
  );
}
