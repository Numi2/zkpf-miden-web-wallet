import { TX_PROVER_ENDPOINT } from "@/lib/constants";
import { toast } from "sonner";

export async function submitTransactionWithRetry(
  transactionRequest: any,
  client: any,
  accountId: any,
  delegate: boolean = true,
) {
  const { TransactionRequest, WebClient, AccountId, TransactionProver } =
    await import("@demox-labs/miden-sdk");
  
  // Type validation - throw error if types don't match
  if (!(transactionRequest instanceof TransactionRequest)) {
    console.error("Invalid transactionRequest type:", transactionRequest?.constructor?.name);
    throw new Error(`Expected TransactionRequest but got ${transactionRequest?.constructor?.name}`);
  }
  if (!(client instanceof WebClient)) {
    console.error("Invalid client type:", client?.constructor?.name);
    throw new Error(`Expected WebClient but got ${client?.constructor?.name}`);
  }
  if (!(accountId instanceof AccountId)) {
    console.error("Invalid accountId type:", accountId?.constructor?.name);
    throw new Error(`Expected AccountId but got ${accountId?.constructor?.name}`);
  }

  const executedTransaction = await client.executeTransaction(
    accountId,
    transactionRequest,
  );
  let provenTx: any;
  
  if (delegate) {
    // Try remote prover first, then fallback to local prover
    let remoteProverSuccess = false;
    
    try {
      console.log("Attempting remote proving with endpoint:", TX_PROVER_ENDPOINT);
      const remoteProver = TransactionProver.newRemoteProver(TX_PROVER_ENDPOINT);
      provenTx = await client.proveTransaction(executedTransaction, remoteProver);
      remoteProverSuccess = true;
      console.log("Remote proving succeeded");
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn("Remote prover unavailable, using local prover:", errorMessage);
      
      // Log network-related issues but don't alarm the user - fallback will handle it
      const isNetworkError = errorMessage.includes("Failed to fetch") || 
          errorMessage.includes("CORS") || 
          errorMessage.includes("NetworkError") ||
          errorMessage.includes("transaction prover error");
      
      if (isNetworkError) {
        console.log("Network/CORS error detected, falling back to local prover");
      }
    }
    
    // Fallback to local prover if remote failed
    if (!remoteProverSuccess) {
      try {
        console.log("Falling back to local prover...");
        toast.info("Remote prover unavailable, using local prover (this may take longer)...", {
          position: "top-right",
          duration: 4000,
        });
        const localProver = TransactionProver.newLocalProver();
        provenTx = await client.proveTransaction(executedTransaction, localProver);
        console.log("Local proving succeeded");
      } catch (localError: unknown) {
        const localErrorMessage = localError instanceof Error ? localError.message : String(localError);
        console.error("Local prover also failed:", localErrorMessage);
        toast.error("Transaction proving failed. Please try again.", {
          position: "top-right",
        });
        throw new Error(`Transaction proving failed. Remote: Network error, Local: ${localErrorMessage}`);
      }
    }
  } else {
    // do not delegate - use local prover directly
    console.log("Using local prover (delegate=false)");
    const localProver = TransactionProver.newLocalProver();
    provenTx = await client.proveTransaction(executedTransaction, localProver);
  }
  
  console.log("Transaction proven, submitting...");
  const submissionHeight = await client.submitProvenTransaction(
    provenTx,
    executedTransaction,
  );
  console.log("Submitted at height:", submissionHeight);
  await client.applyTransaction(executedTransaction, submissionHeight);
  return executedTransaction.id().toHex();
}
