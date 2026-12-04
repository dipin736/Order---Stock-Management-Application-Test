from django.db import transaction

from apps.catalog.models import Product, StockAdjustment
from apps.core.exceptions import InvalidStockAdjustmentError


def deactivate_product(*, product_id: int) -> Product:
    """Deactivate a product safely inside a transaction."""
    with transaction.atomic():
        product = Product.objects.select_for_update().get(pk=product_id)
        if product.is_active:
            product.is_active = False
            product.save(update_fields=["is_active", "updated_at"])
        return product


def adjust_product_stock(
    *,
    product_id: int,
    change_quantity: int,
    reason: str,
    user,
) -> StockAdjustment:
    """
    Atomically adjust a product's stock level using row-level locking and
    append an immutable StockAdjustment audit record.
    """
    cleaned_reason = (reason or "").strip()
    if not cleaned_reason:
        raise InvalidStockAdjustmentError(
            message="A reason is required for stock adjustments.",
            details={"reason": ["This field may not be blank."]},
        )

    with transaction.atomic():
        product = Product.objects.select_for_update().get(pk=product_id)
        previous_quantity = product.stock_quantity
        new_quantity = previous_quantity + change_quantity

        if new_quantity < 0:
            raise InvalidStockAdjustmentError(
                message=(
                    f"Insufficient stock for adjustment on {product.sku}: "
                    f"current {previous_quantity}, change {change_quantity}."
                ),
                details={
                    "product": product.sku,
                    "current_quantity": previous_quantity,
                    "change_quantity": change_quantity,
                    "resulting_quantity": new_quantity,
                },
            )

        product.stock_quantity = new_quantity
        product.save(update_fields=["stock_quantity", "updated_at"])

        adjustment = StockAdjustment.objects.create(
            product=product,
            previous_quantity=previous_quantity,
            change_quantity=change_quantity,
            new_quantity=new_quantity,
            reason=cleaned_reason,
            changed_by=user,
        )
        return adjustment
