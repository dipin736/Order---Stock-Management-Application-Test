from decimal import Decimal

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.catalog.models import Product, StockAdjustment


class ProductSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=255, trim_whitespace=True)
    sku = serializers.CharField(max_length=64, trim_whitespace=True)
    category = serializers.CharField(max_length=120, trim_whitespace=True)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2)
    stock_quantity = serializers.IntegerField(min_value=0)
    reorder_level = serializers.IntegerField(min_value=0)
    is_low_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            "id",
            "name",
            "sku",
            "description",
            "category",
            "unit_price",
            "stock_quantity",
            "reorder_level",
            "is_active",
            "is_low_stock",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "is_low_stock", "created_at", "updated_at")

    @extend_schema_field(serializers.BooleanField())
    def get_is_low_stock(self, obj: Product) -> bool:
        return obj.stock_quantity <= obj.reorder_level

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Product name cannot be blank.")
        return cleaned

    def validate_sku(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("SKU cannot be blank.")
        qs = Product.objects.filter(sku__iexact=cleaned)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"A product with SKU '{cleaned}' already exists."
            )
        return cleaned

    def validate_category(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Category cannot be blank.")
        return cleaned

    def validate_unit_price(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Unit price must be greater than zero.")
        return value


class StockAdjustmentCreateSerializer(serializers.Serializer):
    change_quantity = serializers.IntegerField()
    reason = serializers.CharField(max_length=500, trim_whitespace=True, allow_blank=False)

    def validate_reason(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Reason cannot be blank.")
        return cleaned


class StockAdjustmentSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    changed_by_username = serializers.CharField(source="changed_by.username", read_only=True)

    class Meta:
        model = StockAdjustment
        fields = (
            "id",
            "product",
            "product_sku",
            "product_name",
            "previous_quantity",
            "change_quantity",
            "new_quantity",
            "reason",
            "changed_by",
            "changed_by_username",
            "changed_at",
        )
        read_only_fields = fields
