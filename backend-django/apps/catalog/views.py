from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.catalog.filters import ProductFilter
from apps.catalog.models import Product, StockAdjustment
from apps.catalog.serializers import (
    ProductSerializer,
    StockAdjustmentCreateSerializer,
    StockAdjustmentSerializer,
)
from apps.catalog.services import adjust_product_stock, deactivate_product
from apps.core.permissions import ProductPermission, scope_products_for_user


@extend_schema_view(
    list=extend_schema(tags=["Products"], summary="List products with search and filters"),
    retrieve=extend_schema(tags=["Products"], summary="Retrieve a product"),
    create=extend_schema(tags=["Products"], summary="Create a product (Admin only)"),
    update=extend_schema(tags=["Products"], summary="Update a product (Admin only)"),
    partial_update=extend_schema(tags=["Products"], summary="Partially update a product (Admin only)"),
)
class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsAuthenticated, ProductPermission]
    filterset_class = ProductFilter
    search_fields = ["name", "sku"]
    ordering_fields = ["created_at", "name", "sku", "unit_price", "stock_quantity"]
    ordering = ["-created_at", "-id"]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self):
        queryset = Product.objects.all()
        if self.action == "list":
            return scope_products_for_user(queryset, self.request.user)
        return queryset

    @extend_schema(
        tags=["Products"],
        summary="Deactivate a product (Admin only)",
        request=None,
        responses={200: ProductSerializer},
    )
    @action(detail=True, methods=["post"], url_path="deactivate")
    def deactivate(self, request, pk=None):
        product = self.get_object()
        updated = deactivate_product(product_id=product.id)
        return Response(ProductSerializer(updated).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Products"],
        summary="Adjust product stock manually (Admin / Inventory Manager)",
        request=StockAdjustmentCreateSerializer,
        responses={200: StockAdjustmentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="adjust-stock")
    def adjust_stock(self, request, pk=None):
        product = self.get_object()
        serializer = StockAdjustmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        adjustment = adjust_product_stock(
            product_id=product.id,
            change_quantity=serializer.validated_data["change_quantity"],
            reason=serializer.validated_data["reason"],
            user=request.user,
        )
        return Response(
            StockAdjustmentSerializer(adjustment).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=["Products"],
        summary="List stock adjustment history for a product",
        responses={200: StockAdjustmentSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="adjustments")
    def adjustments(self, request, pk=None):
        product = self.get_object()
        qs = StockAdjustment.objects.filter(product=product).select_related(
            "product", "changed_by"
        )
        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = StockAdjustmentSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = StockAdjustmentSerializer(qs, many=True)
        return Response(serializer.data)

    @extend_schema(
        tags=["Products"],
        summary="List distinct product categories",
        responses={200: {"type": "array", "items": {"type": "string"}}},
    )
    @action(detail=False, methods=["get"], url_path="categories")
    def categories(self, request):
        qs = scope_products_for_user(Product.objects.all(), request.user)
        cats = sorted(set(qs.values_list("category", flat=True)))
        return Response(cats)
