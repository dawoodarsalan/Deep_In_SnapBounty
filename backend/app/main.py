from __future__ import annotations

import os
import secrets
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from eth_account import Account
from eth_account.messages import encode_defunct

from app.ai.engine import ObjectDetector

_db_url = os.getenv("DATABASE_URL", "./snapbounty.db")
if _db_url.startswith("sqlite:///"):
    _db_url = _db_url.replace("sqlite:///", "", 1)
DB_PATH = Path(_db_url)
UPLOAD_DIR = Path("./uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
THRESHOLD = float(os.getenv("AI_CONFIDENCE_THRESHOLD", "0.70"))
CHAIN_ID = int(os.getenv("CHAIN_ID", "43113"))
CONTRACT_ADDRESS = os.getenv("CONTRACT_ADDRESS", "")
VERIFIER_KEY = os.getenv("VERIFIER_PRIVATE_KEY", "")

app = FastAPI(title="SnapBounty API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("CORS_ORIGINS", "*").split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

detector = ObjectDetector(THRESHOLD)


def db() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with db() as connection:
        connection.executescript("""
        CREATE TABLE IF NOT EXISTS auth_nonces (
            address TEXT PRIMARY KEY,
            nonce TEXT NOT NULL,
            expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS submissions (
            id TEXT PRIMARY KEY,
            challenge_id INTEGER,
            participant TEXT,
            sha256 TEXT,
            normalized_hash TEXT,
            status TEXT,
            result TEXT,
            approval_id TEXT,
            approval_expiry INTEGER,
            created_at INTEGER
        );
        """)


@app.on_event("startup")
def startup() -> None:
    init_db()
    detector.load()


class AuthChallengeRequest(BaseModel):
    address: str


class AuthVerifyRequest(BaseModel):
    address: str
    signature: str


@app.get("/health")
def health():
    return {"status": "ok", "ai_model_loaded": detector.model is not None}


@app.get("/ready")
def ready():
    init_db()
    return {"ready": True, "contract_configured": bool(CONTRACT_ADDRESS)}


@app.post("/api/auth/challenge")
def auth_challenge(payload: AuthChallengeRequest):
    address = payload.address.lower()
    if not address.startswith("0x") or len(address) != 42:
        raise HTTPException(400, "Invalid wallet address")
    nonce = secrets.token_hex(16)
    expires = int(time.time()) + 300
    with db() as connection:
        connection.execute(
            "INSERT INTO auth_nonces(address, nonce, expires_at) VALUES (?, ?, ?) "
            "ON CONFLICT(address) DO UPDATE SET nonce=excluded.nonce, expires_at=excluded.expires_at",
            (address, nonce, expires),
        )
    message = f"Sign in to SnapBounty\nAddress: {address}\nNonce: {nonce}"
    return {"message": message, "nonce": nonce, "expiresAt": expires}


@app.post("/api/auth/verify")
def auth_verify(payload: AuthVerifyRequest):
    address = payload.address.lower()
    with db() as connection:
        row = connection.execute("SELECT nonce, expires_at FROM auth_nonces WHERE address=?", (address,)).fetchone()
    if not row or row["expires_at"] < int(time.time()):
        raise HTTPException(401, "Authentication challenge expired")
    message = f"Sign in to SnapBounty\nAddress: {address}\nNonce: {row['nonce']}"
    try:
        recovered = Account.recover_message(encode_defunct(text=message), signature=payload.signature)
    except Exception as exc:
        raise HTTPException(401, "Invalid signature") from exc
    if recovered.lower() != address:
        raise HTTPException(401, "Signature wallet mismatch")
    token = secrets.token_urlsafe(32)
    return {"authenticated": True, "address": address, "sessionToken": token}


DEMO_CHALLENGES = [
    {"id": 1, "title": "Bottle Hunt", "category": "bottle", "description": "Photograph a visible water bottle.", "reward": 0.1, "expiresAt": "2027-12-31T23:59:59Z", "creator": "0x0000000000000000000000000000000000000000", "status": "Preview"},
    {"id": 2, "title": "Coffee Quest", "category": "cup", "description": "Photograph a coffee cup.", "reward": 0.05, "expiresAt": "2027-12-31T23:59:59Z", "creator": "0x0000000000000000000000000000000000000000", "status": "Preview"},
    {"id": 3, "title": "Tech Finder", "category": "laptop", "description": "Photograph a visible laptop.", "reward": 0.08, "expiresAt": "2027-12-31T23:59:59Z", "creator": "0x0000000000000000000000000000000000000000", "status": "Preview"},
]


@app.get("/api/challenges")
def challenges():
    return {"challenges": DEMO_CHALLENGES}


@app.get("/api/challenges/{challenge_id}")
def challenge(challenge_id: int):
    found = next((item for item in DEMO_CHALLENGES if item["id"] == challenge_id), None)
    if not found:
        raise HTTPException(404, "Challenge not found")
    return found


@app.post("/api/verify-image")
async def verify_image(
    challengeId: int,
    participant: str,
    target: str,
    file: UploadFile = File(...),
):
    if not participant.startswith("0x") or len(participant) != 42:
        raise HTTPException(400, "Valid participant wallet required")
    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(400, "Empty image")
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(413, "Image exceeds 10 MB")
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(415, "Upload a JPEG, PNG or WebP image")

    result = detector.detect(raw)
    sha256 = result["sha256"]
    normalized = result["normalized_hash"]

    with db() as connection:
        duplicate = connection.execute(
            "SELECT id FROM submissions WHERE normalized_hash=? AND status='approved'",
            (normalized,),
        ).fetchone()

    if duplicate:
        status = "rejected"
        reason = "This normalized image was already rewarded."
        approval = None
    else:
        matches = [
            item for item in result.get("detected_objects", [])
            if item["category"].lower() == target.lower()
        ]
        confident = [item for item in matches if item["confidence"] >= THRESHOLD]
        if confident:
            status = "approved"
            reason = "Target object detected above the confidence threshold."
            approval = None
            if VERIFIER_KEY and CONTRACT_ADDRESS:
                account = Account.from_key(VERIFIER_KEY)
                approval_id = "0x" + uuid.uuid4().hex
                expires = int(time.time()) + 900
                domain = {
                    "name": "SnapBounty",
                    "version": "1",
                    "chainId": CHAIN_ID,
                    "verifyingContract": CONTRACT_ADDRESS,
                }
                message_types = {
                    "AIApproval": [
                        {"name": "challengeId", "type": "uint256"},
                        {"name": "participant", "type": "address"},
                        {"name": "imageHash", "type": "bytes32"},
                        {"name": "approvalId", "type": "bytes32"},
                        {"name": "expiresAt", "type": "uint256"},
                    ]
                }
                from eth_account.messages import encode_typed_data
                typed = encode_typed_data(
                    domain,
                    message_types,
                    {
                        "challengeId": challengeId,
                        "participant": participant,
                        "imageHash": "0x" + normalized,
                        "approvalId": approval_id,
                        "expiresAt": expires,
                    },
                )
                signature = Account.sign_message(typed, private_key=VERIFIER_KEY).signature.hex()
                approval = {
                    "challengeId": challengeId,
                    "participant": participant,
                    "imageHash": "0x" + normalized,
                    "approvalId": approval_id,
                    "expiresAt": expires,
                    "signature": "0x" + signature,
                }
        elif matches:
            status = "review"
            reason = "Target detected, but confidence is uncertain."
            approval = None
        else:
            status = "rejected"
            reason = f"No confident {target} detection found."
            approval = None

    submission_id = str(uuid.uuid4())
    with db() as connection:
        connection.execute(
            "INSERT INTO submissions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (submission_id, challengeId, participant.lower(), sha256, normalized, status,
             reason, approval["approvalId"] if approval else None,
             approval["expiresAt"] if approval else None, int(time.time())),
        )

    result.update({
        "submissionId": submission_id,
        "status": status,
        "reason": reason,
        "target": target,
        "approval": approval,
    })
    return result


@app.get("/api/submissions/{submission_id}")
def submission(submission_id: str):
    with db() as connection:
        row = connection.execute("SELECT * FROM submissions WHERE id=?", (submission_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Submission not found")
    return dict(row)


@app.get("/api/blockchain/status")
def blockchain_status():
    return {
        "chainId": CHAIN_ID,
        "chainName": "Avalanche Fuji C-Chain",
        "contractAddress": CONTRACT_ADDRESS or None,
        "explorerUrl": "https://explorer-test.avax.network/c-chain",
    }


@app.get("/api/blockchain/transactions")
def transactions():
    return {"transactions": []}


@app.get("/api/analytics/platform")
def analytics():
    return {
        "fundedChallenges": len(DEMO_CHALLENGES),
        "completedChallenges": 0,
        "pendingChallenges": len(DEMO_CHALLENGES),
        "escrowedTestAvax": 0.23,
        "participantRewardsTestAvax": 0,
        "platformFeesTestAvax": 0,
        "confirmedTransactions": 0,
        "source": "Preview data plus live contract state when configured",
    }


@app.get("/api/analytics/user/{wallet}")
def user_analytics(wallet: str):
    return {"wallet": wallet, "completedChallenges": 0, "earnedTestAvax": 0, "withdrawableTestAvax": 0}
