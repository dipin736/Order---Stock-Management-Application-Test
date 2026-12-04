from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.test import APIClient

from apps.catalog.models import Product
from apps.core.permissions import ALL_ROLES, ROLE_ADMIN, ROLE_INVENTORY, ROLE_SALES
from apps.customers.models import Customer

User = get_user_model()


@pytest.fixture
def role_groups(db):
    return {role: Group.objects.get_or_create(name=role)[0] for role in ALL_ROLES}


@pytest.fixture
def make_user(db, role_groups):
    def _make_user(username: str, role: str | None = None, password: str = "Pass1234!"):
        user = User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password=password,
        )
        if role is not None:
            user.groups.add(role_groups[role])
        return user

    return _make_user


@pytest.fixture
def admin_user(make_user):
    return make_user("admin_user", ROLE_ADMIN)


@pytest.fixture
def sales_user(make_user):
    return make_user("sales_user", ROLE_SALES)


@pytest.fixture
def other_sales_user(make_user):
    return make_user("other_sales_user", ROLE_SALES)


@pytest.fixture
def inventory_user(make_user):
    return make_user("inventory_user", ROLE_INVENTORY)


@pytest.fixture
def auth_client():
    def _client(user=None):
        client = APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        return client

    return _client


@pytest.fixture
def sample_product(db):
    return Product.objects.create(
        name="Widget Alpha",
        sku="AB-100",
        description="Standard widget",
        category="Hardware",
        unit_price=Decimal("25.50"),
        stock_quantity=20,
        reorder_level=5,
        is_active=True,
    )


@pytest.fixture
def second_product(db):
    return Product.objects.create(
        name="Widget Beta",
        sku="CD-200",
        description="Secondary widget",
        category="Electronics",
        unit_price=Decimal("10.00"),
        stock_quantity=10,
        reorder_level=3,
        is_active=True,
    )


@pytest.fixture
def sample_customer(db):
    return Customer.objects.create(
        name="Acme Corp",
        email="buyer@acme.com",
        phone="555-0100",
        billing_address="100 Main St",
        is_active=True,
    )
