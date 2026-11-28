# SnapBounty

SnapBounty is an AI-assisted photographic challenge marketplace on Avalanche Fuji Testnet.

## Prerequisites

- Node.js 24+
- Python 3.11+
- Core Wallet or MetaMask
- Fuji test AVAX

## Windows setup

```powershell
cd D:\Hackthon\frontend
npm install
npm run dev
```

```powershell
cd D:\Hackthon\backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8001
```

```powershell
cd D:\Hackthon\blockchain
npm install
npm run compile
npm test
npm run deploy:local
```

Fuji deployment:

```powershell
$env:FUJI_RPC_URL="https://api.avax-test.network/ext/bc/C/rpc"
$env:DEPLOYER_PRIVATE_KEY="<dedicated test-wallet private key>"
$env:VERIFIER_ADDRESS="<dedicated verifier address>"
$env:TREASURY_ADDRESS="<dedicated treasury address>"
npm run deploy:fuji
```

Never paste or commit private keys. Configure dedicated testnet wallets only in environment variables.

## Core workflow

1. Connect a wallet.
2. Create a funded challenge.
3. Upload an image.
4. The backend runs SSDLite320 object detection.
5. Approved verification produces an EIP-712 signature.
6. The contract validates the signature and credits 80% to the participant and 20% to the platform treasury.
7. The participant withdraws the credited balance.

## Docker

```powershell
docker compose up --build
```

Frontend: http://localhost:5173  
API: http://localhost:8001/docs

## Vercel multi-service deployment

The root `vercel.json` configures `backend` (FastAPI) and `frontend` (Vite) as services. `/api/*` is publicly routed to FastAPI; all other paths are routed to the Vite frontend. The browser uses same-origin API paths, so no Vercel service binding is needed; bindings are for server-side service-to-service calls.

Import this repository into Vercel and deploy it as a multi-service project. Configure the backend environment variables from `.env.example` in Vercel. Do not configure `VITE_API_URL`; the frontend calls `/api` on the shared project domain. Persistent storage is required for durable submission/auth records; Vercel function filesystem storage is ephemeral, so configure an external database before production use.
