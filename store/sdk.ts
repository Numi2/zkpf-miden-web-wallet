import {
  ADD_ADDRESS_API,
  ERROR_THROWN_ON_VERSION_MISMATCH,
  ERROR_THROWN_ON_VERSION_MISMATCH_11_TO_12,
  MIDEN_WEB_WALLET_LOCAL_STORAGE_KEY,
  NETWORK_ID,
  RPC_ENDPOINT,
} from "@/lib/constants";
import axios from "axios";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

export interface MidenSdkConfig {
  endpoint?: string;
}

export interface MidenSdkState {
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  blockNum: number;
  config: MidenSdkConfig;
  account: string;
  isSyncing: boolean;
}

export interface MidenSdkActions {
  initializeSdk: (config: MidenSdkConfig) => Promise<void>;
  syncState: (client: any) => Promise<void>;
  initializeAccount: (client: any) => Promise<void>;
  createNewAccount: () => Promise<any>;
  setAccount: (account: string) => void;
}

export type MidenSdkStore = MidenSdkState & MidenSdkActions;

export const createMidenSdkStore = () =>
  create<MidenSdkStore>()(
    immer((set, get) => ({
      isLoading: false,
      isInitialized: false,
      error: null,
      config: { endpoint: RPC_ENDPOINT },
      blockNum: 0,
      account: "",
      isSyncing: false,

      setAccount: (account: string) => {
        set((state) => {
          state.account = account;
        });
      },

      initializeSdk: async (config: MidenSdkConfig) => {
        if (typeof window === "undefined") {
          set((state) => {
            state.error =
              "Cannot instantiate Miden SDK client outside of browser environment";
          });
          return;
        }

        // Prevent re-initialization
        if (get().isInitialized || get().isLoading) {
          return;
        }

        set((state) => {
          state.isLoading = true;
          state.error = null;
          state.config = { ...state.config, ...config };
        });

        let client: any = null;
        try {
          const { WebClient } = await import("@demox-labs/miden-sdk");
          // Initialize WebClient following Miden docs pattern
          // Use endpoint from config if provided, otherwise use RPC_ENDPOINT
          const endpoint = config.endpoint || RPC_ENDPOINT;
          client = await WebClient.createClient(endpoint);
          set((state) => {
            state.error = null;
          });

          await get().initializeAccount(client);
          
          // Initial sync
          const value = await client.syncState();
          set((state) => {
            state.blockNum = value.blockNum();
            state.isLoading = false;
            state.isInitialized = true;
          });
        } catch (error: any) {
          // client was on previous version, clear indexedDB and reload
          const errorStr = error?.toString?.() || "";
          if (errorStr.includes(ERROR_THROWN_ON_VERSION_MISMATCH)) {
            indexedDB.deleteDatabase("MidenClientDB");
            window.location.reload();
            return;
          }
          if (errorStr.includes(ERROR_THROWN_ON_VERSION_MISMATCH_11_TO_12)) {
            indexedDB.deleteDatabase("MidenClientDB");
            localStorage.clear();
            window.location.reload();
            return;
          }

          set((state) => {
            state.error =
              error instanceof Error
                ? error.message
                : "Failed to initialize Miden SDK client";
            state.isLoading = false;
            state.isInitialized = true; // Mark as initialized even on error to prevent retry loops
          });
        } finally {
          // Terminate the initialization client - the provider will create its own for polling
          if (client) {
            client.terminate();
          }
        }
      },

      syncState: async (client: any) => {
        if (!client) {
          return;
        }

        // Prevent concurrent sync operations to avoid WASM aliasing errors
        if (get().isSyncing) {
          return;
        }

        set((state) => {
          state.isSyncing = true;
        });

        try {
          const value = await client.syncState();
          set((state) => {
            state.blockNum = value.blockNum();
            state.error = null;
          });
        } catch {
          // Silently handle sync errors to prevent crash
        } finally {
          set((state) => {
            state.isSyncing = false;
          });
        }
      },

      initializeAccount: async (client: any) => {
        const { setAccount, error } = get();

        const { AccountStorageMode, WebClient, AccountInterface, Address } =
          await import("@demox-labs/miden-sdk");
        if (!(client instanceof WebClient)) {
          throw new Error("Miden SDK client not initialized");
        }
        const accountID = localStorage.getItem(
          MIDEN_WEB_WALLET_LOCAL_STORAGE_KEY,
        );
        if (accountID) {
          try {
            setAccount(accountID);
            return;
          } catch (error) {
            set((state) => {
              state.error =
                error instanceof Error
                  ? error.message
                  : "Failed to deserialize saved account";
            });
          }

          try {
            axios.get(ADD_ADDRESS_API(accountID));
          } catch {
            // Silently handle backend API errors
          }
        } else {
          // Create account following Miden docs pattern
          // Note: SDK v0.12.3 uses newWallet(), newer versions may use createAccount()
          // Try createAccount() first if available, fallback to newWallet() for compatibility
          let newAccount;
          try {
            // Check if createAccount exists at runtime (for future SDK versions)
            const clientAny = client as any;
            if (typeof clientAny.createAccount === 'function') {
              newAccount = await clientAny.createAccount();
            } else {
              newAccount = await client.newWallet(
                AccountStorageMode.private(),
                false,
                0,
              );
            }
          } catch (error) {
            // Fallback to newWallet if createAccount doesn't exist or fails
            newAccount = await client.newWallet(
              AccountStorageMode.private(),
              false,
              0,
            );
          }
          const NID = await NETWORK_ID();
          const newAccountId = newAccount
            .id()
            .toBech32(NID, AccountInterface.BasicWallet);
          setAccount(newAccountId);
          localStorage.setItem(
            MIDEN_WEB_WALLET_LOCAL_STORAGE_KEY,
            newAccountId,
          );

          try {
            await axios.get(ADD_ADDRESS_API(newAccountId));
          } catch {
            // Silently handle backend API errors
          }
        }
      },

      createNewAccount: async () => {
        const { WebClient, AccountStorageMode } = await import(
          "@demox-labs/miden-sdk"
        );
        const NID = await NETWORK_ID();
        // Initialize WebClient following Miden docs pattern
        const client = await WebClient.createClient(RPC_ENDPOINT);
        const { setAccount } = get();
        if (!client) {
          throw new Error(
            "Miden SDK client or account storage not initialized",
          );
        }
        try {
          // Try createAccount() first if available, fallback to newWallet() for compatibility
          // Note: SDK v0.12.3 uses newWallet(), newer versions may use createAccount()
          let newAccount;
          try {
            // Check if createAccount exists at runtime (for future SDK versions)
            const clientAny = client as any;
            if (typeof clientAny.createAccount === 'function') {
              newAccount = await clientAny.createAccount();
            } else {
              newAccount = await client.newWallet(
                AccountStorageMode.private(),
                false,
                0,
              );
            }
          } catch (error) {
            // Fallback to newWallet if createAccount doesn't exist or fails
            newAccount = await client.newWallet(
              AccountStorageMode.private(),
              false,
              0,
            );
          }
          setAccount(newAccount.id().toBech32(NID, 0));
          localStorage.setItem(
            MIDEN_WEB_WALLET_LOCAL_STORAGE_KEY,
            newAccount.serialize().toString(),
          );
          return newAccount;
        } finally {
          // Always terminate the client when done, following Miden docs pattern
          client.terminate();
        }
      },
    })),
  );
