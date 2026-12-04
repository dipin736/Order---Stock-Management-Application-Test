from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.catalog.models import Product
from apps.core.exceptions import (
    InactiveEntityError,
    InsufficientStockError,
    InvalidStatusTransitionError,
    NonDraftOrderEditError,
)
from apps.customers.models import Customer
from apps.orders.models import (
    Order,
    OrderAction,
    OrderHistory,
    OrderItem,
    OrderSequence,
    OrderStatus,
)

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    OrderStatus.DRAFT: {OrderStatus.CONFIRMED, OrderStatus.CANCELLED},
    OrderStatus.CONFIRMED: {OrderStatus.SHIPPED, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


def _get_prefetched_order(order_id: int) -> Order:
    return (
        Order.objects.select_related("customer", "created_by")
        .prefetch_related("items__product")
        .get(pk=order_id)
    )


def generate_order_number(order_year: int) -> str:
    """Generate a sequential, concurrency-safe order number like ORD-2026-000001."""
    with transaction.atomic():
        OrderSequence.objects.get_or_create(year=order_year, defaults={"last_number": 0})
    seq = OrderSequence.objects.select_for_update().get(year=order_year)
    seq.last_number += 1
    seq.save(update_fields=["last_number"])
    return f"ORD-{order_year}-{seq.last_number:06d}"


def _resolve_and_price_items(items_data: list[dict]) -> tuple[list[dict], Decimal]:
    if not items_data:
        raise ValidationError({"items": ["An order must contain at least one item."]})

    seen_product_ids: set[int] = set()
    product_ids: list[int] = []
    for item in items_data:
        product_obj = item["product"]
        product_id = product_obj.id if isinstance(product_obj, Product) else int(product_obj)
        if product_id in seen_product_ids:
            raise ValidationError(
                {"items": ["A product may appear only once in an order."]}
            )
        seen_product_ids.add(product_id)
        product_ids.append(product_id)

        if int(item["quantity"]) < 1:
            raise ValidationError({"items": ["Quantity must be at least 1."]})

    products_by_id = {
        p.id: p for p in Product.objects.filter(id__in=product_ids)
    }
    missing = [pid for pid in product_ids if pid not in products_by_id]
    if missing:
        raise ValidationError({"items": [f"Unknown product ID(s): {missing}."]})

    prepared_lines: list[dict] = []
    total_amount = Decimal("0.00")

    for item in items_data:
        product_obj = item["product"]
        product_id = product_obj.id if isinstance(product_obj, Product) else int(product_obj)
        product = products_by_id[product_id]
        if not product.is_active:
            raise InactiveEntityError(
                message=f"Product '{product.sku}' is inactive and cannot be added to an order.",
                code="inactive_product",
                details={"product": product.sku, "product_id": product.id},
            )
        quantity = int(item["quantity"])
        unit_price = product.unit_price
        line_total = (unit_price * quantity).quantize(Decimal("0.01"))
        total_amount += line_total
        prepared_lines.append(
            {
                "product": product,
                "quantity": quantity,
                "unit_price": unit_price,
                "line_total": line_total,
            }
        )

    return prepared_lines, total_amount.quantize(Decimal("0.01"))


def _resolve_active_customer(customer_ref) -> Customer:
    customer_id = (
        customer_ref.id if isinstance(customer_ref, Customer) else int(customer_ref)
    )
    customer = Customer.objects.filter(pk=customer_id).first()
    if customer is None:
        raise ValidationError({"customer": ["Customer does not exist."]})
    if not customer.is_active:
        raise InactiveEntityError(
            message=f"Customer '{customer.name}' is inactive and cannot be used for an order.",
            code="inactive_customer",
            details={"customer": customer.id},
        )
    return customer


def create_order(
    *,
    customer_ref,
    items_data: list[dict],
    user,
    order_date=None,
) -> Order:
    """Create a DRAFT order with snapshot unit prices and an initial audit entry."""
    with transaction.atomic():
        customer = _resolve_active_customer(customer_ref)
        prepared_lines, total_amount = _resolve_and_price_items(items_data)
        effective_date = order_date or timezone.localdate()
        order_number = generate_order_number(effective_date.year)

        order = Order.objects.create(
            order_number=order_number,
            customer=customer,
            order_date=effective_date,
            status=OrderStatus.DRAFT,
            total_amount=total_amount,
            created_by=user,
        )

        OrderItem.objects.bulk_create(
            [
                OrderItem(
                    order=order,
                    product=line["product"],
                    quantity=line["quantity"],
                    unit_price=line["unit_price"],
                    line_total=line["line_total"],
                )
                for line in prepared_lines
            ]
        )

        OrderHistory.objects.create(
            order=order,
            action=OrderAction.CREATED,
            from_status=None,
            to_status=OrderStatus.DRAFT,
            performed_by=user,
        )

        return _get_prefetched_order(order.id)


def update_draft_order(*, order_id: int, data: dict) -> Order:
    """Update a DRAFT order's customer, date, or line items. Rejects non-DRAFT orders."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        if order.status != OrderStatus.DRAFT:
            raise NonDraftOrderEditError(
                message=f"Order {order.order_number} cannot be modified in {order.status} status.",
                details={"status": order.status},
            )

        if "customer" in data:
            order.customer = _resolve_active_customer(data["customer"])

        if "order_date" in data:
            order.order_date = data["order_date"]

        if "items" in data:
            prepared_lines, total_amount = _resolve_and_price_items(data["items"])
            order.items.all().delete()
            OrderItem.objects.bulk_create(
                [
                    OrderItem(
                        order=order,
                        product=line["product"],
                        quantity=line["quantity"],
                        unit_price=line["unit_price"],
                        line_total=line["line_total"],
                    )
                    for line in prepared_lines
                ]
            )
            order.total_amount = total_amount

        order.save()
        return _get_prefetched_order(order.id)


def _lock_products_in_pk_order(product_ids: list[int]) -> dict[int, Product]:
    sorted_ids = sorted(set(product_ids))
    return {
        p.id: p
        for p in Product.objects.select_for_update()
        .filter(id__in=sorted_ids)
        .order_by("id")
    }


def confirm_order(*, order_id: int, user) -> Order:
    """
    Confirm a DRAFT order atomically:
    - Locks the Order row and re-reads status (idempotent if already CONFIRMED).
    - Locks all involved Product rows in ascending PK order to prevent deadlocks.
    - Checks every item's stock before deducting any; reports all short products.
    """
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.status == OrderStatus.CONFIRMED:
            return _get_prefetched_order(order.id)

        if OrderStatus.CONFIRMED not in ALLOWED_TRANSITIONS[order.status]:
            raise InvalidStatusTransitionError(
                message=f"Cannot confirm an order in {order.status} status.",
                details={"from_status": order.status, "to_status": OrderStatus.CONFIRMED},
            )

        items = list(order.items.select_related("product").order_by("product_id"))
        if not items:
            raise ValidationError({"items": ["Cannot confirm an order without items."]})

        locked_products = _lock_products_in_pk_order([item.product_id for item in items])

        shortages = []
        for item in items:
            product = locked_products[item.product_id]
            if product.stock_quantity < item.quantity:
                shortages.append(
                    {
                        "product": product.sku,
                        "requested": item.quantity,
                        "available": product.stock_quantity,
                    }
                )

        if shortages:
            raise InsufficientStockError(
                message="Not enough stock to confirm the order.",
                details=shortages,
            )

        for item in items:
            product = locked_products[item.product_id]
            product.stock_quantity -= item.quantity
            product.save(update_fields=["stock_quantity", "updated_at"])

        order.status = OrderStatus.CONFIRMED
        order.save(update_fields=["status", "updated_at"])

        OrderHistory.objects.create(
            order=order,
            action=OrderAction.CONFIRMED,
            from_status=OrderStatus.DRAFT,
            to_status=OrderStatus.CONFIRMED,
            performed_by=user,
        )

        return _get_prefetched_order(order.id)


def cancel_order(*, order_id: int, user) -> Order:
    """
    Cancel a DRAFT or CONFIRMED order atomically:
    - Idempotent if already CANCELLED.
    - Restores deducted stock only when transitioning from CONFIRMED.
    """
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.status == OrderStatus.CANCELLED:
            return _get_prefetched_order(order.id)

        if OrderStatus.CANCELLED not in ALLOWED_TRANSITIONS[order.status]:
            raise InvalidStatusTransitionError(
                message=f"Cannot cancel an order in {order.status} status.",
                details={"from_status": order.status, "to_status": OrderStatus.CANCELLED},
            )

        previous_status = order.status
        if previous_status == OrderStatus.CONFIRMED:
            items = list(order.items.order_by("product_id"))
            locked_products = _lock_products_in_pk_order(
                [item.product_id for item in items]
            )
            for item in items:
                product = locked_products[item.product_id]
                product.stock_quantity += item.quantity
                product.save(update_fields=["stock_quantity", "updated_at"])

        order.status = OrderStatus.CANCELLED
        order.save(update_fields=["status", "updated_at"])

        OrderHistory.objects.create(
            order=order,
            action=OrderAction.CANCELLED,
            from_status=previous_status,
            to_status=OrderStatus.CANCELLED,
            performed_by=user,
        )

        return _get_prefetched_order(order.id)


def _transition_order_simple(
    *,
    order_id: int,
    target_status: str,
    action: str,
    user,
) -> Order:
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.status == target_status:
            return _get_prefetched_order(order.id)

        if target_status not in ALLOWED_TRANSITIONS[order.status]:
            raise InvalidStatusTransitionError(
                message=f"Cannot transition order from {order.status} to {target_status}.",
                details={"from_status": order.status, "to_status": target_status},
            )

        previous_status = order.status
        order.status = target_status
        order.save(update_fields=["status", "updated_at"])

        OrderHistory.objects.create(
            order=order,
            action=action,
            from_status=previous_status,
            to_status=target_status,
            performed_by=user,
        )

        return _get_prefetched_order(order.id)


def ship_order(*, order_id: int, user) -> Order:
    return _transition_order_simple(
        order_id=order_id,
        target_status=OrderStatus.SHIPPED,
        action=OrderAction.SHIPPED,
        user=user,
    )


def deliver_order(*, order_id: int, user) -> Order:
    return _transition_order_simple(
        order_id=order_id,
        target_status=OrderStatus.DELIVERED,
        action=OrderAction.DELIVERED,
        user=user,
    )
