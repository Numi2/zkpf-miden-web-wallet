import { RPC_ENDPOINT } from "@/lib/constants";
import { FaucetInfo } from "@/store/balance";

export type ProofOfFundsArtifact = {
  scheme: "miden-pof-self-send-v0";
  account: string;
  faucetId: string;
  faucetSymbol: string;
  amount: number;
  amountBaseUnits: string;
  txId: string;
  proofBase64: string;
  nullifiers: string[];
  refBlock: number;
  expirationBlock: number;
  timestamp: string;
};

const toBaseUnits = (amount: number, decimals: number): bigint => {
  const scaled = Math.trunc(Number(amount) * 10 ** decimals);
  return BigInt(scaled);
};

/**
 * Builds a self-transfer transaction and proves it locally to attest
 * that the account controls at least the requested amount.
 *
 * The transaction is NOT submitted or applied; only the proof is returned.
 */
export async function generateProofOfFunds(
  accountBech32: string,
  faucet: FaucetInfo,
  amount: number,
): Promise<ProofOfFundsArtifact> {
  const {
    WebClient,
    Address,
    AccountId,
    Note,
    NoteType,
    NoteAssets,
    FungibleAsset,
    Felt,
    OutputNote,
    TransactionRequestBuilder,
    MidenArrays,
    TransactionProver,
  } = await import("@demox-labs/miden-sdk");

  const client = await WebClient.createClient(RPC_ENDPOINT);

  try {
    await client.syncState();

    const address = Address.fromBech32(accountBech32);
    const accountId = address.accountId();
    const faucetId = AccountId.fromHex(faucet.address);
    const amountInBase = toBaseUnits(amount, faucet.decimals);

    const noteAssets = new NoteAssets([
      new FungibleAsset(faucetId, amountInBase),
    ]);

    // Self-directed P2ID note proves spendability of the requested amount.
    const p2idNote = Note.createP2IDNote(
      accountId,
      accountId,
      noteAssets,
      NoteType.Public,
      new Felt(BigInt(0)),
    );

    const outputNote = OutputNote.full(p2idNote);
    const txRequest = new TransactionRequestBuilder()
      .withOwnOutputNotes(new MidenArrays.OutputNoteArray([outputNote]))
      .build();

    const executedTx = await client.executeTransaction(accountId, txRequest);
    const prover = TransactionProver.newLocalProver();
    const provenTx = await client.proveTransaction(executedTx, prover);

    const proofBytes = provenTx.serialize();
    const proofBase64 = btoa(String.fromCharCode(...proofBytes));

    return {
      scheme: "miden-pof-self-send-v0",
      account: accountBech32,
      faucetId: faucet.address,
      faucetSymbol: faucet.symbol,
      amount,
      amountBaseUnits: amountInBase.toString(),
      txId: provenTx.id().toHex(),
      proofBase64,
      nullifiers: provenTx.nullifiers().map((w) => w.toHex()),
      refBlock: provenTx.refBlockNumber(),
      expirationBlock: provenTx.expirationBlockNumber(),
      timestamp: new Date().toISOString(),
    };
  } finally {
    client.terminate();
  }
}
