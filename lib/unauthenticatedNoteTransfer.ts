import { RPC_ENDPOINT, TX_PROVER_ENDPOINT } from "@/lib/constants";

type Logger = (message: string) => void;

const defaultLogger: Logger = (message: string) => console.log(message);

/**
 * Demonstrates unauthenticated note transfer chain using a delegated prover on the Miden Network.
 * Creates a chain of P2ID (Pay to ID) notes: Alice → wallet 1 → wallet 2 → wallet 3 → wallet 4 → wallet 5.
 *
 * Throws an error if executed in a non-browser environment.
 */
export async function unauthenticatedNoteTransfer(
  log: Logger = defaultLogger,
): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("Run unauthenticatedNoteTransfer inside a browser context.");
  }

  const {
    WebClient,
    AccountStorageMode,
    NoteType,
    TransactionProver,
    Note,
    NoteAssets,
    OutputNoteArray,
    Felt,
    FungibleAsset,
    NoteAndArgsArray,
    NoteAndArgs,
    TransactionRequestBuilder,
    OutputNote,
  } = await import("@demox-labs/miden-sdk");

  const client = await WebClient.createClient(RPC_ENDPOINT);
  const prover = TransactionProver.newRemoteProver(TX_PROVER_ENDPOINT);

  const logLine = (message: string) => log(message);

  try {
    logLine("🚀 Starting unauthenticated note transfer demo");
    logLine(`Latest block: ${(await client.syncState()).blockNum()}`);

    // ── Creating new accounts ──────────────────────────────────────────────────────
    logLine("[STEP 1] Creating wallet accounts");
    const alice = await client.newWallet(AccountStorageMode.public(), true, 0);
    logLine(`Alice account ID: ${alice.id().toString()}`);

    const wallets: Array<Awaited<ReturnType<typeof client.newWallet>>> = [];
    for (let i = 0; i < 5; i++) {
      const wallet = await client.newWallet(
        AccountStorageMode.public(),
        true,
        0,
      );
      wallets.push(wallet);
      logLine(`Wallet ${i + 1} ID: ${wallet.id().toString()}`);
    }

    // ── Creating new faucet ──────────────────────────────────────────────────────
    logLine("[STEP 2] Deploying a fungible faucet");
    const faucet = await client.newFaucet(
      AccountStorageMode.public(),
      false,
      "MID",
      8,
      BigInt(1_000_000),
      0,
    );
    logLine(`Faucet ID: ${faucet.id().toString()}`);

    // ── mint 10 000 MID to Alice ──────────────────────────────────────────────────
    logLine("[STEP 3] Minting tokens to Alice");
    {
      const txResult = await client.executeTransaction(
        faucet.id(),
        client.newMintTransactionRequest(
          alice.id(),
          faucet.id(),
          NoteType.Public,
          BigInt(10_000),
        ),
      );
      const proven = await client.proveTransaction(txResult, prover);
      const submissionHeight = await client.submitProvenTransaction(
        proven,
        txResult,
      );
      await client.applyTransaction(txResult, submissionHeight);
    }

    logLine("Waiting for settlement...");
    await new Promise((resolve) => setTimeout(resolve, 7_000));
    await client.syncState();

    // ── Consume the freshly minted note ──────────────────────────────────────────
    logLine("[STEP 4] Consuming minted tokens");
    const noteIds = (await client.getConsumableNotes(alice.id())).map((rec) =>
      rec.inputNoteRecord().id().toString(),
    );

    if (noteIds.length > 0) {
      const txResult = await client.executeTransaction(
        alice.id(),
        client.newConsumeTransactionRequest(noteIds),
      );
      const proven = await client.proveTransaction(txResult, prover);
      const submissionHeight = await client.submitProvenTransaction(
        proven,
        txResult,
      );
      await client.applyTransaction(txResult, submissionHeight);
      await client.syncState();
    }

    // ── Create unauthenticated note transfer chain ───────────────────────────────
    logLine("[STEP 5] Creating unauthenticated note transfer chain");
    logLine(
      "Transfer chain: Alice → Wallet 1 → Wallet 2 → Wallet 3 → Wallet 4 → Wallet 5",
    );

    for (let i = 0; i < wallets.length; i++) {
      logLine(`--- Unauthenticated transfer ${i + 1} ---`);

      const sender = i === 0 ? alice : wallets[i - 1];
      const receiver = wallets[i];

      logLine(`Sender: ${sender.id().toString()}`);
      logLine(`Receiver: ${receiver.id().toString()}`);

      const assets = new NoteAssets([
        new FungibleAsset(faucet.id(), BigInt(50)),
      ]);
      const receiverAccountId = receiver.id();

      const p2idNote = Note.createP2IDNote(
        sender.id(),
        receiverAccountId,
        assets,
        NoteType.Public,
        new Felt(BigInt(0)), // aux value
      );

      const outputP2ID = OutputNote.full(p2idNote);

      logLine("Creating P2ID note...");
      {
        const txResult = await client.executeTransaction(
          sender.id(),
          new TransactionRequestBuilder()
            .withOwnOutputNotes(new OutputNoteArray([outputP2ID]))
            .build(),
        );
        const proven = await client.proveTransaction(txResult, prover);
        const submissionHeight = await client.submitProvenTransaction(
          proven,
          txResult,
        );
        await client.applyTransaction(txResult, submissionHeight);
      }

      logLine("Consuming P2ID note with unauthenticated input...");

      const noteIdAndArgs = new NoteAndArgs(p2idNote, null);

      const consumeRequest = new TransactionRequestBuilder()
        .withUnauthenticatedInputNotes(new NoteAndArgsArray([noteIdAndArgs]))
        .build();

      {
        const txResult = await client.executeTransaction(
          receiver.id(),
          consumeRequest,
        );
        const proven = await client.proveTransaction(txResult, prover);
        const submissionHeight = await client.submitProvenTransaction(
          proven,
          txResult,
        );
        const txExecutionResult = await client.applyTransaction(
          txResult,
          submissionHeight,
        );

        const txId = txExecutionResult
          .executedTransaction()
          .id()
          .toHex()
          .toString();

        logLine(
          `✅ Consumed Note Tx on MidenScan: https://testnet.midenscan.com/tx/${txId}`,
        );
      }
    }

    logLine("✅ Asset transfer chain completed successfully!");
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error occurred";
    logLine(`❌ Unauthenticated transfer failed: ${message}`);
    throw error;
  } finally {
    client.terminate();
  }
}
