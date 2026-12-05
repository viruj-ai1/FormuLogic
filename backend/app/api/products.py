"""Product API router."""

from typing import List
from fastapi import APIRouter, HTTPException

from app.core.utils import now_iso as _now_iso
from app.repositories.product_repo import ProductRepository
from app.schemas import ProductCreate, ProductOut

router = APIRouter()
_repo = ProductRepository()


@router.get("/api/products", response_model=List[ProductOut])
def list_products():
    rows = _repo.list_all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "api_name": r.api_name,
            "therapeutic_area": r.therapeutic_area,
            "description": r.description,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/api/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate):
    r = _repo.create(
        name=payload.name,
        api_name=payload.api_name,
        therapeutic_area=payload.therapeutic_area,
        description=payload.description,
        created_at=_now_iso(),
    )
    return {
        "id": r.id,
        "name": r.name,
        "api_name": r.api_name,
        "therapeutic_area": r.therapeutic_area,
        "description": r.description,
        "created_at": r.created_at,
    }


@router.get("/api/products/{product_id}", response_model=ProductOut)
def get_product(product_id: int):
    r = _repo.get_by_id(product_id)
    if not r:
        raise HTTPException(status_code=404, detail="Product not found")
    return {
        "id": r.id,
        "name": r.name,
        "api_name": r.api_name,
        "therapeutic_area": r.therapeutic_area,
        "description": r.description,
        "created_at": r.created_at,
    }


@router.delete("/api/products/{product_id}", status_code=204)
def delete_product(product_id: int):
    if not _repo.delete(product_id):
        raise HTTPException(status_code=404, detail="Product not found")
    return None
