from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.core.management import call_command
from rest_framework import status

from apps.catalog.models import Product
from apps.orders.models import Order


@pytest.mark.django_db
class TestRoleBasedPermissions:
    def test_unauthenticated_requests_return_401(self, auth_client):
        anon = auth_client()
        assert anon.get("/api/products/").status_code == status.HTTP_401_UNAUTHORIZED
        assert anon.get("/api/customers/").status_code == status.HTTP_401_UNAUTHORIZED
        assert anon.get("/api/orders/").status_code == status.HTTP_401_UNAUTHORIZED

    def test_permissions_matrix_across_roles(
        self,
        auth_client,
        admin_user,
        sales_user,
        other_sales_user,
        inventory_user,
        sample_customer,
        sample_product,
    ):
        admin_c = auth_client(admin_user)
        sales_c = auth_client(sales_user)
        other_sales_c = auth_client(other_sales_user)
        inv_c = auth_client(inventory_user)

        # Product creation: Admin yes, Sales no, Inventory no
        prod_payload = {
            "name": "New Prod",
            "sku": "NEW-1",
            "category": "Hardware",
            "unit_price": "12.00",
            "stock_quantity": 10,
            "reorder_level": 2,
        }
        assert sales_c.post("/api/products/", prod_payload, format="json").status_code == 403
        assert inv_c.post("/api/products/", prod_payload, format="json").status_code == 403
        assert admin_c.post("/api/products/", prod_payload, format="json").status_code == 201

        # Stock adjustment: Admin & Inventory yes, Sales no
        assert (
            sales_c.post(
                f"/api/products/{sample_product.id}/adjust-stock/",
                {"change_quantity": 1, "reason": "Test"},
                format="json",
            ).status_code
            == 403
        )
        assert (
            inv_c.post(
                f"/api/products/{sample_product.id}/adjust-stock/",
                {"change_quantity": 1, "reason": "Cycle count"},
                format="json",
            ).status_code
            == 200
        )

        # Customers: Inventory Manager denied
        assert inv_c.get("/api/customers/").status_code == 403
        assert sales_c.get("/api/customers/").status_code == 200

        # Order created by sales_user
        order_id = sales_c.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 2}],
            },
            format="json",
        ).data["id"]

        # Inventory Manager cannot confirm or cancel, other sales user cannot confirm/view
        assert inv_c.post(f"/api/orders/{order_id}/confirm/").status_code == 403
        assert other_sales_c.post(f"/api/orders/{order_id}/confirm/").status_code == 403
        assert other_sales_c.get(f"/api/orders/{order_id}/").status_code == 403

        # Sales user confirms own order
        assert sales_c.post(f"/api/orders/{order_id}/confirm/").status_code == 200

        # Ship: Sales user denied (403), Inventory Manager allowed (200)
        assert sales_c.post(f"/api/orders/{order_id}/ship/").status_code == 403
        assert inv_c.post(f"/api/orders/{order_id}/ship/").status_code == 200

        # Deliver: Inventory Manager denied (403, Shipped only), Admin allowed (200)
        assert inv_c.post(f"/api/orders/{order_id}/deliver/").status_code == 403
        assert admin_c.post(f"/api/orders/{order_id}/deliver/").status_code == 200

    def test_sales_user_sees_only_active_products_and_own_orders(
        self,
        auth_client,
        sales_user,
        other_sales_user,
        sample_customer,
        sample_product,
    ):
        inactive = Product.objects.create(
            name="Hidden Inactive",
            sku="HID-1",
            category="Hardware",
            unit_price=Decimal("5.00"),
            stock_quantity=10,
            reorder_level=1,
            is_active=False,
        )
        sales_c = auth_client(sales_user)
        other_c = auth_client(other_sales_user)

        prod_list = sales_c.get("/api/products/")
        assert prod_list.status_code == 200
        ids = [p["id"] for p in prod_list.data["results"]]
        assert sample_product.id in ids
        assert inactive.id not in ids
        assert sales_c.get(f"/api/products/{inactive.id}/").status_code == 403

        own_order = sales_c.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 1}],
            },
            format="json",
        ).data["id"]
        other_order = other_c.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 1}],
            },
            format="json",
        ).data["id"]

        orders_list = sales_c.get("/api/orders/")
        order_ids = [o["id"] for o in orders_list.data["results"]]
        assert own_order in order_ids
        assert other_order not in order_ids


@pytest.mark.django_db
class TestSearchFilteringPaginationAndSwagger:
    def test_combined_order_filters_and_no_n_plus_one_queries(
        self,
        auth_client,
        admin_user,
        sample_customer,
        sample_product,
        second_product,
        django_assert_num_queries,
    ):
        client = auth_client(admin_user)
        today = date.today()
        yesterday = today - timedelta(days=1)

        o1 = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "order_date": str(today),
                "items": [{"product": sample_product.id, "quantity": 1}],
            },
            format="json",
        ).data["id"]
        client.post(f"/api/orders/{o1}/confirm/")

        client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "order_date": str(yesterday),
                "items": [{"product": second_product.id, "quantity": 1}],
            },
            format="json",
        )

        # Combined filters in one request
        resp = client.get(
            "/api/orders/",
            {
                "search": "acme.com",
                "status": "CONFIRMED",
                "customer": sample_customer.id,
                "product": sample_product.id,
                "order_date_from": str(today),
                "order_date_to": str(today),
            },
        )
        assert resp.status_code == 200
        assert resp.data["count"] == 1
        assert resp.data["results"][0]["id"] == o1

        # Create 8 more orders and ensure query count stays bounded (no N+1)
        for _ in range(8):
            client.post(
                "/api/orders/",
                {
                    "customer": sample_customer.id,
                    "items": [
                        {"product": sample_product.id, "quantity": 1},
                        {"product": second_product.id, "quantity": 1},
                    ],
                },
                format="json",
            )

        with django_assert_num_queries(6):
            list_resp = client.get("/api/orders/")
            assert list_resp.status_code == 200
            assert list_resp.data["count"] == 10

    def test_swagger_docs_and_seed_command(self, auth_client, admin_user):
        call_command("seed_data")
        call_command("seed_data")  # idempotent second run
        assert Order.objects.count() == 3

        client = auth_client(admin_user)
        schema_resp = client.get("/api/schema/")
        assert schema_resp.status_code == 200
        docs_resp = client.get("/api/docs/")
        assert docs_resp.status_code == 200
