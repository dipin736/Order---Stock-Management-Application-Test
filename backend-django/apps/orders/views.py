from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import OrderPermission, scope_orders_for_user
from apps.orders.filters import OrderFilter
from apps.orders.models import Order, OrderHistory
from apps.orders.serializers import (
    OrderHistorySerializer,
    OrderSerializer,
    OrderWriteSerializer,
)
from apps.orders.services import (
    cancel_order,
    confirm_order,
    create_order,
    deliver_order,
    ship_order,
    update_draft_order,
)


@extend_schema_view(
    list=extend_schema(tags=["Orders"], summary="List orders with search and filters"),
    retrieve=extend_schema(tags=["Orders"], summary="Retrieve an order with line items"),
    create=extend_schema(
        tags=["Orders"],
        summary="Create a new DRAFT order with line items",
        request=OrderWriteSerializer,
        responses={201: OrderSerializer},
    ),
    update=extend_schema(
        tags=["Orders"],
        summary="Replace a DRAFT order",
        request=OrderWriteSerializer,
        responses={200: OrderSerializer},
    ),
    partial_update=extend_schema(
        tags=["Orders"],
        summary="Partially update a DRAFT order",
        request=OrderWriteSerializer,
        responses={200: OrderSerializer},
    ),
)
class OrderViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, OrderPermission]
    filterset_class = OrderFilter
    search_fields = ["order_number", "customer__name", "customer__email"]
    ordering_fields = ["created_at", "order_date", "total_amount", "order_number"]
    ordering = ["-created_at", "-id"]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self):
        qs = Order.objects.select_related("customer", "created_by").prefetch_related(
            "items__product"
        )
        if self.action == "list":
            return scope_orders_for_user(qs, self.request.user)
        return qs

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return OrderWriteSerializer
        return OrderSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = create_order(
            customer_ref=serializer.validated_data["customer"],
            items_data=serializer.validated_data["items"],
            order_date=serializer.validated_data.get("order_date"),
            user=request.user,
        )
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        order = update_draft_order(order_id=instance.id, data=serializer.validated_data)
        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Orders"],
        summary="Confirm a DRAFT order and reserve stock",
        request=None,
        responses={200: OrderSerializer},
    )
    @action(detail=True, methods=["post"], url_path="confirm")
    def confirm(self, request, pk=None):
        order = self.get_object()
        updated = confirm_order(order_id=order.id, user=request.user)
        return Response(OrderSerializer(updated).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Orders"],
        summary="Mark a CONFIRMED order as SHIPPED (Admin / Inventory Manager)",
        request=None,
        responses={200: OrderSerializer},
    )
    @action(detail=True, methods=["post"], url_path="ship")
    def ship(self, request, pk=None):
        order = self.get_object()
        updated = ship_order(order_id=order.id, user=request.user)
        return Response(OrderSerializer(updated).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Orders"],
        summary="Mark a SHIPPED order as DELIVERED (Admin only)",
        request=None,
        responses={200: OrderSerializer},
    )
    @action(detail=True, methods=["post"], url_path="deliver")
    def deliver(self, request, pk=None):
        order = self.get_object()
        updated = deliver_order(order_id=order.id, user=request.user)
        return Response(OrderSerializer(updated).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Orders"],
        summary="Cancel a DRAFT or CONFIRMED order (restores stock if CONFIRMED)",
        request=None,
        responses={200: OrderSerializer},
    )
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        order = self.get_object()
        updated = cancel_order(order_id=order.id, user=request.user)
        return Response(OrderSerializer(updated).data, status=status.HTTP_200_OK)

    @extend_schema(
        tags=["Orders"],
        summary="Retrieve append-only audit trail for an order",
        responses={200: OrderHistorySerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        order = self.get_object()
        entries = OrderHistory.objects.filter(order=order).select_related("performed_by")
        serializer = OrderHistorySerializer(entries, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
