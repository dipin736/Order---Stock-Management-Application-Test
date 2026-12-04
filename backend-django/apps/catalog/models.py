from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class Product(models.Model):
    name = models.CharField(max_length=255)
    sku = models.CharField(max_length=64)
    description = models.TextField(blank=True, default="")
    category = models.CharField(max_length=120, db_index=True)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    stock_quantity = models.IntegerField(default=0)
    reorder_level = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(Lower("sku"), name="unique_product_sku_ci"),
            models.CheckConstraint(
                condition=Q(unit_price__gt=Decimal("0.00")),
                name="product_unit_price_gt_zero",
            ),
            models.CheckConstraint(
                condition=Q(stock_quantity__gte=0),
                name="product_stock_non_negative",
            ),
            models.CheckConstraint(
                condition=Q(reorder_level__gte=0),
                name="product_reorder_level_non_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.sku} - {self.name}"


class StockAdjustment(models.Model):
    product = models.ForeignKey(
        Product,
        related_name="stock_adjustments",
        on_delete=models.PROTECT,
    )
    previous_quantity = models.IntegerField()
    change_quantity = models.IntegerField()
    new_quantity = models.IntegerField()
    reason = models.CharField(max_length=500)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="stock_adjustments",
        on_delete=models.PROTECT,
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(new_quantity__gte=0),
                name="stock_adjustment_new_qty_non_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product.sku}: {self.previous_quantity} -> {self.new_quantity}"
