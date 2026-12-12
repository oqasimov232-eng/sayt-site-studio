"""Derive the release key from the encrypted project secret; never persist it in source."""
import datetime
import hashlib
import os
import sys
from pathlib import Path
from Crypto.PublicKey import RSA
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

seed = os.environ["CLAN_ANDROID_SIGNING_SEED"].encode()
counter = 0
def random_bytes(length):
    global counter
    data = b""
    while len(data) < length:
        data += hashlib.sha256(seed + counter.to_bytes(8, "big")).digest()
        counter += 1
    return data[:length]

rsa = RSA.generate(2048, randfunc=random_bytes)
key = serialization.load_der_private_key(rsa.export_key(format="DER", pkcs=8), password=None)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "CLAN.AZ Android")])
certificate = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
    .public_key(key.public_key()).serial_number(1)
    .not_valid_before(datetime.datetime(2026, 12, 1))
    .not_valid_after(datetime.datetime(2056, 12, 1)).sign(key, hashes.SHA256()))
out = Path(sys.argv[1])
out.write_bytes(pkcs12.serialize_key_and_certificates(b"clan", key, certificate, None, serialization.BestAvailableEncryption(seed)))
out.chmod(0o600)