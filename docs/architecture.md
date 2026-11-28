# SnapBounty Architecture

Browser → React/Vite wallet integration → FastAPI → Torchvision SSDLite320 → SQLite → EIP-712 approval → SnapBounty Solidity escrow on Avalanche Fuji.

The contract is authoritative for challenge escrow, completion, balances and withdrawals. The backend is authoritative for AI verification and approval issuance. Uploaded photographs are processed off-chain and not stored on-chain.
