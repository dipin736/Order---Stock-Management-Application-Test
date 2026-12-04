from django.db.models import QuerySet
from rest_framework.permissions import BasePermission, SAFE_METHODS

ROLE_ADMIN = "Admin"
ROLE_SALES = "Sales User"
ROLE_INVENTORY = "Inventory Manager"

ALL_ROLES = (ROLE_ADMIN, ROLE_SALES, ROLE_INVENTORY)


def get_user_role(user) -> str | None:
    """Resolve the user's primary assessment role from Django Groups (or superuser)."""
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return ROLE_ADMIN
    group_names = set(user.groups.values_list("name", flat=True))
    for role in ALL_ROLES:
        if role in group_names:
            return role
    return None


def has_any_role(user, *roles: str) -> bool:
    return get_user_role(user) in roles


def scope_products_for_user(queryset: QuerySet, user) -> QuerySet:
    """Sales Users may only view active products; Admin and Inventory Manager see all."""
    if get_user_role(user) == ROLE_SALES:
        return queryset.filter(is_active=True)
    return queryset


def scope_orders_for_user(queryset: QuerySet, user) -> QuerySet:
    """Sales Users may only view their own orders; Admin and Inventory Manager see all."""
    if get_user_role(user) == ROLE_SALES:
        return queryset.filter(created_by=user)
    return queryset


class ProductPermission(BasePermission):
    """
    Products:
    - View: Admin (all), Sales User (active only), Inventory Manager (all)
    - Create / Edit / Deactivate: Admin only
    - Adjust stock / view adjustment logs: Admin, Inventory Manager
    """

    def has_permission(self, request, view) -> bool:
        role = get_user_role(request.user)
        if role is None:
            return False

        action = getattr(view, "action", None)
        if action in ("list", "retrieve") or request.method in SAFE_METHODS:
            if action == "adjustments":
                return role in (ROLE_ADMIN, ROLE_INVENTORY)
            return role in ALL_ROLES

        if action in ("adjust_stock",):
            return role in (ROLE_ADMIN, ROLE_INVENTORY)

        if action in ("create", "update", "partial_update", "deactivate"):
            return role == ROLE_ADMIN

        return role == ROLE_ADMIN

    def has_object_permission(self, request, view, obj) -> bool:
        role = get_user_role(request.user)
        if role == ROLE_SALES and getattr(view, "action", None) == "retrieve":
            return obj.is_active
        return True


class CustomerPermission(BasePermission):
    """Customers: Full CRUD for Admin and Sales User; Inventory Manager denied."""

    def has_permission(self, request, view) -> bool:
        return has_any_role(request.user, ROLE_ADMIN, ROLE_SALES)


class OrderPermission(BasePermission):
    """
    Orders:
    - List / Retrieve / History: Admin (all), Inventory Manager (all), Sales User (own)
    - Create / Update DRAFT / Confirm / Cancel: Admin (all), Sales User (own)
    - Ship: Admin, Inventory Manager
    - Deliver: Admin only (Inventory Manager is Shipped only)
    """

    def has_permission(self, request, view) -> bool:
        role = get_user_role(request.user)
        if role is None:
            return False

        action = getattr(view, "action", None)
        if action in ("list", "retrieve", "history"):
            return role in ALL_ROLES
        if action in ("create", "update", "partial_update", "confirm", "cancel"):
            return role in (ROLE_ADMIN, ROLE_SALES)
        if action == "ship":
            return role in (ROLE_ADMIN, ROLE_INVENTORY)
        if action == "deliver":
            return role == ROLE_ADMIN
        return False

    def has_object_permission(self, request, view, obj) -> bool:
        role = get_user_role(request.user)
        if role == ROLE_ADMIN:
            return True

        action = getattr(view, "action", None)
        if role == ROLE_INVENTORY:
            return action in ("retrieve", "history", "ship")

        if role == ROLE_SALES:
            if action in ("retrieve", "history", "update", "partial_update", "confirm", "cancel"):
                return obj.created_by_id == request.user.id
            return False

        return False
