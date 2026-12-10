from urllib.parse import quote
from django.db import connection
from .models import CatalogBrand, CatalogCategory, CatalogProduct


def list_catalog_categories():
    return CatalogCategory.objects.all()


def list_catalog_products(search_term: str | None = None, category_id: int | None = None):
    cleaned_term = (search_term or "").strip()

    if not cleaned_term:
        qs = CatalogProduct.objects.all()
        if category_id is not None:
            qs = qs.filter(category_id=category_id)
        return list(qs)

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id, code, name, description, fabric, color, size, price, "
            "photos, category_id, category, available "
            "FROM public.search_catalog(%s, %s)",
            [cleaned_term, category_id],
        )
        columns = [col[0] for col in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]

    return [CatalogProduct(**row) for row in rows]


def get_catalog_product(product_id: int) -> CatalogProduct | None:
    return CatalogProduct.objects.filter(pk=product_id).first()


def get_catalog_brand() -> CatalogBrand | None:
    return CatalogBrand.objects.first()


def build_whatsapp_product_url(whatsapp_number: str, product: CatalogProduct) -> str | None:
    digits = "".join(ch for ch in (whatsapp_number or "") if ch.isdigit())
    if not digits:
        return None
    message = (
        f"Hola, me interesa el producto {product.name} "
        f"(código {product.code}, precio ${product.price})."
    )
    return f"https://wa.me/{digits}?text={quote(message)}"