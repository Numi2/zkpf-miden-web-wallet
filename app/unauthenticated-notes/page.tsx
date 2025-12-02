"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { unauthenticatedNoteTransfer } from "@/lib/unauthenticatedNoteTransfer";
import { Loader2, PlayCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export default function UnauthenticatedNotesPage() {
  const [isTransferring, setIsTransferring] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleUnauthenticatedNoteTransfer = async () => {
    setIsTransferring(true);
    setLogs([]);
    setError(null);
    toast.info("Starting unauthenticated note transfer demo...", {
      id: "unauth-demo",
      position: "top-right",
    });
    try {
      await unauthenticatedNoteTransfer((line: string) =>
        setLogs((prev) => [...prev, line]),
      );
      toast.success("Asset transfer chain completed", {
        id: "unauth-demo",
        position: "top-right",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unknown error occurred";
      setError(message);
      toast.error(`Demo failed: ${message}`, {
        id: "unauth-demo",
        position: "top-right",
      });
    } finally {
      setIsTransferring(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 md:px-8 md:py-10 space-y-8">
      <Card className="overflow-hidden border-slate-200 shadow-lg">
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
          <CardHeader className="space-y-4 pb-8">
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="bg-white/10 text-white">
                Version 0.12
              </Badge>
              <span className="text-sm text-white/70">
                Unauthenticated notes & optimistic settlement
              </span>
            </div>
            <CardTitle className="text-3xl md:text-4xl font-semibold">
              Faster-than-blocktime Transfers
            </CardTitle>
            <CardDescription className="text-base text-white/80">
              Spin up temporary wallets, mint assets, and push an unauthenticated
              P2ID note chain (Alice → Wallet 1 → … → Wallet 5) in a single flow.
              This uses the delegated prover and consumes notes within the same
              batch where possible.
            </CardDescription>
            <div className="flex flex-wrap items-center gap-4">
              <Button
                size="lg"
                onClick={handleUnauthenticatedNoteTransfer}
                disabled={isTransferring}
                className="bg-white text-slate-900 hover:bg-white/90"
              >
                {isTransferring ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Working...
                  </>
                ) : (
                  <>
                    <PlayCircle className="mr-2 h-5 w-5" />
                    Run Unauthenticated Note Transfer
                  </>
                )}
              </Button>
              <div className="text-sm text-white/80">
                Uses public testnet endpoints & remote proving. Open the console
                or view the log panel below to follow along.
              </div>
            </div>
          </CardHeader>
        </div>
        <CardContent className="grid gap-6 py-6 md:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-5">
            <Section
              title="Notes, at a Glance"
              items={[
                "Notes are the UTXO layer for Miden accounts, carrying assets plus script logic.",
                "Core parts: assets (0–256), script, up to 128 inputs, a 32-byte serial number, and public metadata.",
                "Scripts run on consumption and can call account interfaces to perform arbitrary logic.",
              ]}
            />
            <Section
              title="Lifecycle"
              items={[
                "Creation: produced in a transaction; stored publicly or privately (hash only).",
                "Validation: operators verify proofs; live notes become consumable.",
                "Discovery: filter via 32-bit tags to balance privacy and efficiency.",
                "Consumption: nullifiers prevent reuse; recipient control via the RECIPIENT hash (serial, script root, inputs).",
              ]}
            />
            <Section
              title="Standard Note Types"
              items={[
                "P2ID: direct asset transfer to a target account ID.",
                "P2IDE: adds timelock + reclaim paths for the sender.",
                "SWAP: atomic exchange; moves the note’s asset to consumer and mints a payback note.",
              ]}
            />
            <Section
              title="Unauthenticated Notes"
              items={[
                "Enable note creation and consumption in the same batch for sub-blocktime settlement.",
                "Great for high-frequency flows: payment channels, optimistic transfers, CLOB-style swaps.",
                "Demo steps: create accounts, deploy faucet, mint to Alice, consume, then chain unauthenticated P2ID notes.",
              ]}
            />
          </div>
          <div className="space-y-3">
            <Card className="border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  Demo Log
                </CardTitle>
                <CardDescription>
                  Live output from the unauthenticated transfer run.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[320px] rounded-md border bg-muted/30 p-3 text-xs font-mono">
                  {logs.length === 0 ? (
                    <div className="text-muted-foreground">
                      No logs yet. Click the button to start the demo.
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {logs.map((line, idx) => (
                        <li key={`${line}-${idx}`} className="text-foreground">
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </ScrollArea>
                {error && (
                  <div className="mt-3 text-sm text-destructive">
                    {error}
                  </div>
                )}
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Resetting the MidenClientDB
                </CardTitle>
                <CardDescription>
                  If you switch networks or see &quot;Failed to build MMR&quot;,
                  clear the browser store and try again.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <pre className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-[11px] font-mono leading-relaxed text-foreground">
{`(async () => {
  const dbs = await indexedDB.databases();
  for (const db of dbs) {
    await indexedDB.deleteDatabase(db.name);
    console.log(\`Deleted database: \${db.name}\`);
  }
  console.log("All databases deleted.");
})();`}
                </pre>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
      <Separator />
    </main>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="text-sm font-semibold text-slate-800">{title}</div>
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
