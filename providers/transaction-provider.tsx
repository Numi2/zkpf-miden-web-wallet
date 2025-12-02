"use client";

import { type ReactNode, createContext, useRef, useContext } from "react";
import { useStore } from "zustand";
import {
  type TransactionStore,
  createTransactionStore,
} from "@/store/transaction";

export type TransactionStoreApi = ReturnType<typeof createTransactionStore>;

export const TransactionStoreContext = createContext<
  TransactionStoreApi | undefined
>(undefined);

export interface Props {
  children: ReactNode;
}

export const TransactionProvider = ({ children }: Props) => {
  const storeRef = useRef<TransactionStoreApi | null>(null);

  if (storeRef.current === null) {
    storeRef.current = createTransactionStore();
  }

  return (
    <TransactionStoreContext.Provider value={storeRef.current}>
      {children}
    </TransactionStoreContext.Provider>
  );
};

export const useTransactionStore = <T,>(
  selector: (store: TransactionStore) => T,
): T => {
  const transactionStoreContext = useContext(TransactionStoreContext);

  if (!transactionStoreContext) {
    throw new Error(`useTransactionStore must be used within TransactionProvider`);
  }

  return useStore(transactionStoreContext, selector);
};
