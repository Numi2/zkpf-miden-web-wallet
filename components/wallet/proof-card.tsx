"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useBalanceStore } from "@/providers/balance-provider";
import { useMidenSdkStore } from "@/providers/sdk-provider";
import { toast } from "sonner";
import {
  ProofOfFundsArtifact,
  generateProofOfFunds,
} from "@/lib/proof-of-funds";
import { FaucetInfo } from "@/store/balance";

const toDisplayNumber = (value: number | undefined) =>
  Number(value ?? 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });

export function ProofCard() {
  const balances = useBalanceStore((state) => state.balances);
  const faucets = useBalanceStore((state) => state.faucets);
  const account = useMidenSdkStore((state) => state.account);

  const [selectedFaucet, setSelectedFaucet] = useState<FaucetInfo | null>(
    faucets[0] ?? null,
  );
  const [amount, setAmount] = useState("100");
  const [proof, setProof] = useState<ProofOfFundsArtifact | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const availableBalance = useMemo(() => {
    if (!selectedFaucet) return 0;
    return balances[selectedFaucet.address] ?? 0;
  }, [balances, selectedFaucet]);

  useEffect(() => {
    const firstWithAddress = faucets.find((f) => !!f.address);
    if (firstWithAddress && !selectedFaucet) {
      setSelectedFaucet(firstWithAddress);
    }
  }, [faucets, selectedFaucet]);

  const generateProof = async () => {
    if (!account) {
      toast.error("Account not loaded yet. Initialize the wallet first.");
      return;
    }
    if (!selectedFaucet) {
      toast.error("No faucet/token selected");
      return;
    }

    const parsedAmount = Number(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      toast.error("Enter a valid amount to prove");
      return;
    }
    if (parsedAmount > availableBalance) {
      toast.error("Amount exceeds available balance");
      return;
    }

    setIsGenerating(true);
    try {
      const artifact = await generateProofOfFunds(
        account,
        selectedFaucet,
        parsedAmount,
      );
      setProof(artifact);
      toast.success("Proof-of-funds generated locally");
    } catch (error) {
      console.error("Failed to generate proof-of-funds", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not generate proof. Please try again.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const copyProof = async () => {
    if (!proof) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(proof, null, 2));
      toast.success("Proof copied to clipboard");
    } catch (error) {
      console.error("Failed to copy proof", error);
      toast.error("Could not copy proof");
    }
  };

  return (
    <Card className="bg-card border-border ring-1 ring-primary/10">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase text-muted-foreground tracking-wide">
              Proof of funds (local prover)
            </p>
            <h2 className="text-xl font-semibold">
              Prove spendability without sending
            </h2>
          </div>
          <Badge variant="secondary" className="text-[11px]">
            zk
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Builds a self-transfer transaction for the requested amount and proves
          it locally (no submission). Share the proof + tx id so a verifier can
          check spendability against current chain state.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-border/80 bg-muted/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Selected asset</span>
            <span className="font-semibold">
              {selectedFaucet ? selectedFaucet.symbol : "—"}
            </span>
          </div>
          <Separator />
          <div className="text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Core concepts</p>
            <p className="mt-1">
              We craft a self-directed P2ID note and prove the transaction with
              the local prover. The proof shows you can spend the stated amount
              without revealing other balances or sending anything on-chain.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Badge variant="outline" className="text-xs px-2 py-1">
              Available: {toDisplayNumber(availableBalance)}
            </Badge>
            {proof && (
              <Badge variant="outline" className="text-xs px-2 py-1">
                tx: {proof.txId.slice(0, 10)}…
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Asset / faucet
            </label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={selectedFaucet?.address ?? ""}
              onChange={(e) =>
                setSelectedFaucet(
                  faucets.find((f) => f.address === e.target.value) ?? null,
                )
              }
            >
              {faucets
                .filter((faucet) => !!faucet.address)
                .map((faucet, idx) => {
                  const addr = faucet.address ?? "";
                  const label = addr ? `${addr.slice(0, 8)}…` : "unknown";
                  return (
                    <option key={addr || idx} value={addr}>
                      {faucet.symbol} ({label})
                    </option>
                  );
                })}
            </select>
            <p className="text-xs text-muted-foreground">
              Select the token you want to attest ownership for.
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Amount to prove
            </label>
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 500"
              inputMode="decimal"
            />
            <p className="text-xs text-muted-foreground">
              Builds a self-send transaction for this amount.
            </p>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button onClick={generateProof} disabled={isGenerating}>
            {isGenerating ? "Generating..." : "Generate proof"}
          </Button>
          {proof && (
            <Button variant="outline" onClick={copyProof}>
              Copy proof
            </Button>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">
              Proof artifact (commitment + metadata)
            </p>
            <Badge variant="outline" className="text-[11px]">
              local prover artifact
            </Badge>
          </div>
          <Textarea
            readOnly
            value={
              proof
                ? JSON.stringify(proof, null, 2)
                : "Generate a proof to view the artifact"
            }
            className="font-mono text-xs bg-background/80"
            rows={8}
          />
          <p className="text-xs text-muted-foreground leading-relaxed">
            Verifier guidance: check the proof bytes against the transaction ID,
            ensure nullifiers are unspent, and optionally re-run verification
            with the SDK. This flow does not submit or apply the transaction.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
