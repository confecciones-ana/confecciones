from django.urls import path

from .views import BrandInfoView, CategoryListView, ProductDetailView, ProductListView

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="catalog-categories"),
    path("products/", ProductListView.as_view(), name="catalog-products"),
    path("products/<int:pk>/", ProductDetailView.as_view(), name="catalog-product-detail"),
    path("brand/", BrandInfoView.as_view(), name="catalog-brand"),
]