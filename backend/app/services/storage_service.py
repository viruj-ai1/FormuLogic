"""File storage service: S3/R2 in production, local disk in development."""

import os
from pathlib import Path
from uuid import uuid4

from app.core.config import get_settings

LOCAL_UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"


def store_uploaded_file(filename: str, content: bytes, subdir: str = "imports") -> str:
    """Persist an uploaded file and return its storage key/path."""
    settings = get_settings()
    safe_name = f"{uuid4().hex}_{Path(filename).name}"

    if settings.environment.lower() == "production":
        import boto3  # type: ignore

        bucket = os.environ["S3_BUCKET"]
        endpoint_url = os.environ.get("S3_ENDPOINT_URL")
        client = boto3.client("s3", endpoint_url=endpoint_url)
        key = f"{subdir}/{safe_name}"
        client.put_object(Bucket=bucket, Key=key, Body=content)
        return f"s3://{bucket}/{key}"

    target_dir = LOCAL_UPLOAD_DIR / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / safe_name
    target_path.write_bytes(content)
    return str(target_path)
