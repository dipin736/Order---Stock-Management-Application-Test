from django.contrib import admin

from apps.orders.models import Order, OrderHistory, OrderItem, OrderSequence


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    autocomplete_fields = ("product",)
    readonly_fields = ("line_total",)


class OrderHistoryInline(admin.TabularInline):
    model = OrderHistory
    extra = 0
    can_delete = False
    fields = ("action", "from_status", "to_status", "performed_by", "performed_at")
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "customer",
        "status",
        "order_date",
        "total_amount",
        "created_by",
        "created_at",
    )
    list_filter = ("status", "order_date", "created_at")
    search_fields = (
        "order_number",
        "customer__name",
        "customer__email",
        "created_by__username",
    )
    autocomplete_fields = ("customer", "created_by")
    readonly_fields = ("created_at", "updated_at")
    list_select_related = ("customer", "created_by")
    ordering = ("-created_at", "-id")
    inlines = [OrderItemInline, OrderHistoryInline]


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ("order", "product", "quantity", "unit_price", "line_total")
    search_fields = ("order__order_number", "product__sku", "product__name")
    autocomplete_fields = ("order", "product")
    list_select_related = ("order", "product")


@admin.register(OrderHistory)
class OrderHistoryAdmin(admin.ModelAdmin):
    list_display = (
        "order",
        "action",
        "from_status",
        "to_status",
        "performed_by",
        "performed_at",
    )
    list_filter = ("action", "to_status", "performed_at")
    search_fields = ("order__order_number", "performed_by__username")
    readonly_fields = (
        "order",
        "action",
        "from_status",
        "to_status",
        "performed_by",
        "performed_at",
    )
    list_select_related = ("order", "performed_by")
    ordering = ("-performed_at", "-id")


@admin.register(OrderSequence)
class OrderSequenceAdmin(admin.ModelAdmin):
    list_display = ("year", "last_number")
    ordering = ("-year",)
