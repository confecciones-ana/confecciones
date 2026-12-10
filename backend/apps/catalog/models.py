from django.db import models


class CatalogCategory(models.Model):
    id = models.BigIntegerField(primary_key=True)
    name = models.TextField()

    class Meta:
        managed = False
        db_table = "catalog_categories"
        ordering = ["name"]


class CatalogProduct(models.Model):
    id = models.BigIntegerField(primary_key=True)
    code = models.TextField()
    name = models.TextField()
    description = models.TextField()
    fabric = models.TextField()
    color = models.TextField()
    size = models.TextField()
    price = models.DecimalField(max_digits=12, decimal_places=2)
    photos = models.JSONField(default=list)
    category_id = models.BigIntegerField()
    category = models.TextField()
    available = models.BooleanField()

    class Meta:
        managed = False
        db_table = "catalog_products"
        ordering = ["id"]


class CatalogBrand(models.Model):
    name = models.TextField(primary_key=True)
    logo = models.TextField()
    primary_color = models.TextField()
    phone = models.TextField()
    whatsapp = models.TextField()
    payment_methods = models.TextField()

    class Meta:
        managed = False
        db_table = "catalog_brand"