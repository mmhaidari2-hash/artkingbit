import React, { useState } from 'react';
import { ethers } from 'ethers';
import { SiweMessage } from 'siwe';
import api from '../api';

export default function LoginWeb3({ onLogin }: { onLogin: (token: string) => void }) {
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    try {
      if (!window.ethereum) {
        alert('Please install MetaMask or another Web3 wallet.');
        return;
      }
      setLoading(true);
      await window.ethereum.request({ method: 'eth_requestAccounts' });
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();

      // Get nonce from server
      const { nonce } = await api.get('/web3/nonce');

      const siweMessage = new SiweMessage({
        domain: window.location.host,
        address,
        statement: 'Sign in to ArtKingBit Dashboard',
        uri: window.location.origin,
        version: '1',
        chainId: Number(network.chainId),
        nonce
      });

      const message = siweMessage.prepareMessage();
      const signature = await signer.signMessage(message);

      const res = await api.post('/web3/siwe-verify', { message, signature });
      const token = res.token;
      if (token) {
        onLogin(token);
      } else {
        alert('SIWE login failed');
      }
    } catch (err: any) {
      console.error('SIWE login error', err);
      alert('SIWE login error: ' + (err?.message || String(err)));
    } finally {
      setLoading(false);
    }
  }

  return <button onClick={handleLogin} disabled={loading}>{loading ? 'Waiting...' : 'Login with Ethereum'}</button>;
}
