from django.contrib import admin

from apps.catalog.models import Product, StockAdjustment


class StockAdjustmentInline(admin.TabularInline):
    model = StockAdjustment
    extra = 0
    can_delete = False
    fields = (
        "previous_quantity",
        "change_quantity",
        "new_quantity",
        "reason",
        "changed_by",
        "changed_at",
    )
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "sku",
        "name",
        "category",
        "unit_price",
        "stock_quantity",
        "reorder_level",
        "is_active",
        "updated_at",
    )
    list_filter = ("is_active", "category")
    search_fields = ("sku", "name", "category")
    readonly_fields = ("created_at", "updated_at")
    ordering = ("-created_at", "-id")
    inlines = [StockAdjustmentInline]


@admin.register(StockAdjustment)
class StockAdjustmentAdmin(admin.ModelAdmin):
    list_display = (
        "product",
        "previous_quantity",
        "change_quantity",
        "new_quantity",
        "changed_by",
        "changed_at",
    )
    list_filter = ("changed_at", "changed_by")
    search_fields = ("product__sku", "product__name", "reason", "changed_by__username")
    readonly_fields = (
        "product",
        "previous_quantity",
        "change_quantity",
        "new_quantity",
        "reason",
        "changed_by",
        "changed_at",
    )
    list_select_related = ("product", "changed_by")
    ordering = ("-changed_at", "-id")
