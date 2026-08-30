import type { Eip1193Provider } from 'ethers';

declare global {
  interface Window {
    /** Injected by MetaMask and other EIP-1193 wallets; absent when none is installed. */
    ethereum?: Eip1193Provider;
  }
}
