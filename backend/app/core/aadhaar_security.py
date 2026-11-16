import os
import re
import hmac
import hashlib
import base64
from typing import Optional
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from backend.app.core.config import settings

# Verhoeff algorithm lookup tables
VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
]

VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
]

VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]

def validate_verhoeff(number_str: str) -> bool:
    """Validate a numeric string using Verhoeff algorithm (standard Aadhaar checksum)."""
    if not number_str.isdigit():
        return False
    c = 0
    # Reverse string
    reversed_str = number_str[::-1]
    for i, ch in enumerate(reversed_str):
        c = VERHOEFF_D[c][VERHOEFF_P[i % 8][int(ch)]]
    return c == 0

def validate_aadhaar(aadhaar: str) -> bool:
    """Validate 12-digit Aadhaar number with Verhoeff checksum."""
    clean = re.sub(r"\s+", "", aadhaar)
    if len(clean) != 12 or not clean.isdigit():
        return False
    # Aadhaar cannot start with 0 or 1 per UIDAI standard
    if clean[0] in ("0", "1"):
        return False
    return validate_verhoeff(clean)

def get_aadhaar_key() -> bytes:
    """Get 32-byte AES key from env or derive from SECRET_KEY."""
    raw_key = os.getenv("AADHAAR_ENCRYPTION_KEY")
    if raw_key:
        return hashlib.sha256(raw_key.encode()).digest()
    return hashlib.sha256(settings.SECRET_KEY.encode()).digest()

def encrypt_aadhaar(aadhaar: str) -> str:
    """Encrypt 12-digit Aadhaar with AES-256-GCM. Returns base64 nonce+ciphertext."""
    clean = re.sub(r"\s+", "", aadhaar)
    key = get_aadhaar_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, clean.encode("utf-8"), None)
    return base64.b64encode(nonce + ciphertext).decode("utf-8")

def decrypt_aadhaar(encrypted_aadhaar: str) -> Optional[str]:
    """Decrypt AES-256-GCM encrypted Aadhaar."""
    if not encrypted_aadhaar:
        return None
    try:
        data = base64.b64decode(encrypted_aadhaar)
        nonce = data[:12]
        ciphertext = data[12:]
        key = get_aadhaar_key()
        aesgcm = AESGCM(key)
        decrypted = aesgcm.decrypt(nonce, ciphertext, None)
        return decrypted.decode("utf-8")
    except Exception:
        return None

def compute_aadhaar_hash(aadhaar: str) -> str:
    """Compute HMAC-SHA256 keyed hash for uniqueness without exposing plaintext."""
    clean = re.sub(r"\s+", "", aadhaar)
    key = get_aadhaar_key()
    return hmac.new(key, clean.encode("utf-8"), hashlib.sha256).hexdigest()

def mask_aadhaar(aadhaar: str) -> str:
    """Return masked format XXXX XXXX 1234."""
    clean = re.sub(r"\s+", "", aadhaar)
    if len(clean) >= 4:
        return f"XXXX XXXX {clean[-4:]}"
    return "XXXX XXXX XXXX"
