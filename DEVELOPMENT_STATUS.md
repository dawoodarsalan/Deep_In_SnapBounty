# Development Status

## Implemented

- React/Vite responsive marketplace UI
- Wallet connection UI for Core Wallet and MetaMask
- Challenge marketplace, create, verification, reward and revenue screens
- FastAPI health, challenge, authentication, verification and analytics endpoints
- SQLite submission and authentication storage
- SSDLite320 object detector with COCO weights when Torchvision can download them
- SHA-256 and normalized-image hashing
- EIP-712 approval generation when verifier key and contract address are configured
- SnapBounty Solidity escrow contract
- 80/20 reward accounting and pull-payment withdrawals
- Smart contract tests for funded creation, signature claims, replay, refund and withdrawal

## Not yet externally completed

- Public Fuji deployment requires test wallet credentials and owner authorization
- Frontend-to-deployed-contract claim and withdrawal transaction wiring requires a deployed address
- Cloud hosting requires Vercel/Render credentials
- Measured AI evaluation data requires a representative local image dataset

## Security limitation

The AI verification service is a trusted off-chain component. It does not prove real-world authenticity or location. Exact normalized hashes are blocked; cropped, edited or visually similar images are not guaranteed to be detected.
