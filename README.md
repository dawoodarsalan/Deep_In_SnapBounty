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
