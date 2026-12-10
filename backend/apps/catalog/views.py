from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    CatalogBrandSerializer,
    CatalogCategorySerializer,
    CatalogProductDetailSerializer,
    CatalogProductListSerializer,
)
from .services import (
    build_whatsapp_product_url,
    get_catalog_brand,
    get_catalog_product,
    list_catalog_categories,
    list_catalog_products,
)


class CategoryListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        categories = list_catalog_categories()
        serializer = CatalogCategorySerializer(categories, many=True)
        return Response({"success": True, "categories": serializer.data})


class ProductListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        search_term = request.query_params.get("q")
        raw_category = request.query_params.get("category")
        category_id = None

        if raw_category not in (None, ""):
            try:
                category_id = int(raw_category)
            except ValueError:
                return Response(
                    {"success": False, "message": "El parámetro 'category' debe ser numérico."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        products = list_catalog_products(search_term=search_term, category_id=category_id)
        serializer = CatalogProductListSerializer(products, many=True)
        return Response({"success": True, "products": serializer.data})


class ProductDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk: int):
        product = get_catalog_product(pk)
        if not product:
            return Response(
                {"success": False, "message": "Producto no encontrado en el catálogo."},
                status=status.HTTP_404_NOT_FOUND,
            )

        brand = get_catalog_brand()
        whatsapp_url = build_whatsapp_product_url(
            brand.whatsapp if brand else "",
            product,
        )

        data = CatalogProductDetailSerializer(product).data
        data["whatsapp_url"] = whatsapp_url
        return Response({"success": True, "product": data})


class BrandInfoView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        brand = get_catalog_brand()
        if not brand:
            return Response(
                {"success": False, "message": "Configuración de marca no disponible."},
                status=status.HTTP_404_NOT_FOUND,
            )
        serializer = CatalogBrandSerializer(brand)
        return Response({"success": True, "brand": serializer.data})