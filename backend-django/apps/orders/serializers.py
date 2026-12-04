from rest_framework import serializers

from apps.catalog.models import Product
from apps.customers.models import Customer
from apps.orders.models import Order, OrderHistory, OrderItem


class OrderItemReadSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product",
            "product_sku",
            "product_name",
            "quantity",
            "unit_price",
            "line_total",
        )
        read_only_fields = fields


class OrderItemWriteSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    quantity = serializers.IntegerField(min_value=1)


class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_email = serializers.EmailField(source="customer.email", read_only=True)
    created_by_username = serializers.CharField(
        source="created_by.username", read_only=True
    )
    items = OrderItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "customer",
            "customer_name",
            "customer_email",
            "order_date",
            "status",
            "total_amount",
            "created_by",
            "created_by_username",
            "created_at",
            "updated_at",
            "items",
        )
        read_only_fields = fields


class OrderWriteSerializer(serializers.Serializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())
    order_date = serializers.DateField(required=False)
    items = OrderItemWriteSerializer(many=True, allow_empty=False)

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("An order must contain at least one item.")
        seen = set()
        for item in value:
            pid = item["product"].id
            if pid in seen:
                raise serializers.ValidationError(
                    "A product may appear only once in an order."
                )
            seen.add(pid)
        return value


class OrderHistorySerializer(serializers.ModelSerializer):
    performed_by_username = serializers.CharField(
        source="performed_by.username", read_only=True
    )

    class Meta:
        model = OrderHistory
        fields = (
            "id",
            "order",
            "action",
            "from_status",
            "to_status",
            "performed_by",
            "performed_by_username",
            "performed_at",
        )
        read_only_fields = fields
