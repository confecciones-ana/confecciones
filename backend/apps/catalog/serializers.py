from rest_framework import serializers

from .models import CatalogBrand, CatalogCategory, CatalogProduct


class CatalogCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CatalogCategory
        fields = ["id", "name"]


class CatalogProductListSerializer(serializers.ModelSerializer):
    class Meta:
        model = CatalogProduct
        fields = [
            "id",
            "code",
            "name",
            "price",
            "photos",
            "category_id",
            "category",
            "available",
        ]


class CatalogProductDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = CatalogProduct
        fields = [
            "id",
            "code",
            "name",
            "description",
            "fabric",
            "color",
            "size",
            "price",
            "photos",
            "category_id",
            "category",
            "available",
        ]


class CatalogBrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = CatalogBrand
        fields = [
            "name",
            "logo",
            "primary_color",
            "phone",
            "whatsapp",
            "payment_methods",
        ]