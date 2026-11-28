# Security Notes

- Dedicated backend verifier private key only
- EIP-712 signatures bind challenge, participant, image hash, approval ID, expiry and chain
- Contract checks challenge state, deadline, signer, participant, duplicate hash and approval replay
- Pull-payment withdrawals reduce transaction-time transfer risk
- Never put private keys in Vite variables or source control
- AI confidence is advisory, not proof of authenticity
