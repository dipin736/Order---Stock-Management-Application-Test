from decimal import Decimal

import pytest
from rest_framework import status

from apps.catalog.models import Product
from apps.customers.models import Customer
from apps.orders.models import Order, OrderHistory, OrderStatus


@pytest.mark.django_db
class TestOrdersCreationAndPricing:
    def test_unit_price_snapshot_is_isolated_from_later_product_updates(
        self, auth_client, admin_user, sales_user, sample_customer, sample_product
    ):
        sales_client = auth_client(sales_user)
        create_resp = sales_client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 2}],
            },
            format="json",
        )
        assert create_resp.status_code == status.HTTP_201_CREATED
        order_id = create_resp.data["id"]
        assert Decimal(create_resp.data["items"][0]["unit_price"]) == Decimal("25.50")
        assert Decimal(create_resp.data["total_amount"]) == Decimal("51.00")

        # Update product price as Admin
        admin_client = auth_client(admin_user)
        patch_resp = admin_client.patch(
            f"/api/products/{sample_product.id}/",
            {"unit_price": "99.00"},
            format="json",
        )
        assert patch_resp.status_code == status.HTTP_200_OK

        # Existing order preserves snapshot price
        order_resp = sales_client.get(f"/api/orders/{order_id}/")
        assert order_resp.status_code == status.HTTP_200_OK
        assert Decimal(order_resp.data["items"][0]["unit_price"]) == Decimal("25.50")
        assert Decimal(order_resp.data["total_amount"]) == Decimal("51.00")

    def test_client_supplied_totals_and_status_are_ignored_server_computes_true_total(
        self, auth_client, sales_user, sample_customer, sample_product, second_product
    ):
        client = auth_client(sales_user)
        resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "order_number": "ORD-FAKE-999",
                "status": "CONFIRMED",
                "total_amount": "0.01",
                "items": [
                    {
                        "product": sample_product.id,
                        "quantity": 2,
                        "unit_price": "0.01",
                        "line_total": "0.02",
                    },
                    {
                        "product": second_product.id,
                        "quantity": 3,
                        "unit_price": "0.01",
                        "line_total": "0.03",
                    },
                ],
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.data["status"] == OrderStatus.DRAFT
        assert resp.data["order_number"].startswith("ORD-")
        assert resp.data["order_number"] != "ORD-FAKE-999"
        # 2 * 25.50 + 3 * 10.00 = 81.00
        assert Decimal(resp.data["total_amount"]) == Decimal("81.00")

    def test_inactive_customer_or_inactive_product_rejected(
        self, auth_client, sales_user, sample_customer, sample_product
    ):
        client = auth_client(sales_user)
        inactive_customer = Customer.objects.create(
            name="Inactive Co", email="inactive@co.com", is_active=False
        )
        inactive_product = Product.objects.create(
            name="Old Item",
            sku="OLD-1",
            category="Legacy",
            unit_price=Decimal("10.00"),
            stock_quantity=5,
            reorder_level=1,
            is_active=False,
        )

        resp_cust = client.post(
            "/api/orders/",
            {
                "customer": inactive_customer.id,
                "items": [{"product": sample_product.id, "quantity": 1}],
            },
            format="json",
        )
        assert resp_cust.status_code == status.HTTP_400_BAD_REQUEST
        assert resp_cust.data["code"] == "inactive_customer"

        resp_prod = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": inactive_product.id, "quantity": 1}],
            },
            format="json",
        )
        assert resp_prod.status_code == status.HTTP_400_BAD_REQUEST
        assert resp_prod.data["code"] == "inactive_product"


@pytest.mark.django_db
class TestOrderLifecycleAndStockRules:
    def test_confirm_deducts_stock_once_and_is_idempotent(
        self, auth_client, sales_user, sample_customer, sample_product
    ):
        client = auth_client(sales_user)
        create_resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 6}],
            },
            format="json",
        )
        order_id = create_resp.data["id"]

        confirm1 = client.post(f"/api/orders/{order_id}/confirm/")
        assert confirm1.status_code == status.HTTP_200_OK
        assert confirm1.data["status"] == OrderStatus.CONFIRMED

        # Repeat confirm must be safe and idempotent
        confirm2 = client.post(f"/api/orders/{order_id}/confirm/")
        assert confirm2.status_code == status.HTTP_200_OK
        assert confirm2.data["status"] == OrderStatus.CONFIRMED

        sample_product.refresh_from_db()
        assert sample_product.stock_quantity == 14  # 20 - 6 deducted once

        # Audit rows: only 'created' and one 'confirmed'
        history = OrderHistory.objects.filter(order_id=order_id).order_by("id")
        assert [h.action for h in history] == ["created", "confirmed"]

    def test_confirm_insufficient_stock_names_all_short_products_and_leaves_stock_unchanged(
        self, auth_client, sales_user, sample_customer, sample_product, second_product
    ):
        client = auth_client(sales_user)
        create_resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [
                    {"product": sample_product.id, "quantity": 25},  # available: 20
                    {"product": second_product.id, "quantity": 15},  # available: 10
                ],
            },
            format="json",
        )
        order_id = create_resp.data["id"]

        confirm_resp = client.post(f"/api/orders/{order_id}/confirm/")
        assert confirm_resp.status_code == status.HTTP_409_CONFLICT
        assert confirm_resp.data["code"] == "insufficient_stock"
        short_skus = {item["product"]: item for item in confirm_resp.data["details"]}
        assert short_skus == {
            "AB-100": {"product": "AB-100", "requested": 25, "available": 20},
            "CD-200": {"product": "CD-200", "requested": 15, "available": 10},
        }

        sample_product.refresh_from_db()
        second_product.refresh_from_db()
        assert sample_product.stock_quantity == 20
        assert second_product.stock_quantity == 10
        assert Order.objects.get(pk=order_id).status == OrderStatus.DRAFT
        assert OrderHistory.objects.filter(order_id=order_id).count() == 1

    def test_cancel_confirmed_order_restores_stock_once_and_draft_cancel_does_not(
        self, auth_client, sales_user, sample_customer, sample_product
    ):
        client = auth_client(sales_user)

        # Draft cancel does not touch stock
        draft_resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 5}],
            },
            format="json",
        )
        draft_id = draft_resp.data["id"]
        assert client.post(f"/api/orders/{draft_id}/cancel/").status_code == 200
        sample_product.refresh_from_db()
        assert sample_product.stock_quantity == 20

        # Confirm then cancel twice restores stock exactly once
        order_resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 7}],
            },
            format="json",
        )
        order_id = order_resp.data["id"]
        assert client.post(f"/api/orders/{order_id}/confirm/").status_code == 200
        sample_product.refresh_from_db()
        assert sample_product.stock_quantity == 13

        cancel1 = client.post(f"/api/orders/{order_id}/cancel/")
        assert cancel1.status_code == status.HTTP_200_OK
        assert cancel1.data["status"] == OrderStatus.CANCELLED

        cancel2 = client.post(f"/api/orders/{order_id}/cancel/")
        assert cancel2.status_code == status.HTTP_200_OK

        sample_product.refresh_from_db()
        assert sample_product.stock_quantity == 20
        history = OrderHistory.objects.filter(order_id=order_id).order_by("id")
        assert [h.action for h in history] == ["created", "confirmed", "cancelled"]

    def test_confirmed_order_cannot_have_items_or_customer_changed(
        self, auth_client, admin_user, sample_customer, sample_product, second_product
    ):
        client = auth_client(admin_user)
        other_customer = Customer.objects.create(
            name="Other Co", email="other@co.com", is_active=True
        )
        create_resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 2}],
            },
            format="json",
        )
        order_id = create_resp.data["id"]
        assert client.post(f"/api/orders/{order_id}/confirm/").status_code == 200

        patch_items = client.patch(
            f"/api/orders/{order_id}/",
            {"items": [{"product": second_product.id, "quantity": 1}]},
            format="json",
        )
        assert patch_items.status_code == status.HTTP_409_CONFLICT
        assert patch_items.data["code"] == "order_not_draft"

        patch_cust = client.patch(
            f"/api/orders/{order_id}/",
            {"customer": other_customer.id},
            format="json",
        )
        assert patch_cust.status_code == status.HTTP_409_CONFLICT
        assert patch_cust.data["code"] == "order_not_draft"

    @pytest.mark.parametrize(
        ("initial_status", "action_endpoint"),
        [
            (OrderStatus.DRAFT, "ship"),
            (OrderStatus.DRAFT, "deliver"),
            (OrderStatus.CONFIRMED, "deliver"),
            (OrderStatus.SHIPPED, "confirm"),
            (OrderStatus.SHIPPED, "cancel"),
            (OrderStatus.DELIVERED, "confirm"),
            (OrderStatus.DELIVERED, "ship"),
            (OrderStatus.DELIVERED, "cancel"),
            (OrderStatus.CANCELLED, "confirm"),
            (OrderStatus.CANCELLED, "ship"),
            (OrderStatus.CANCELLED, "deliver"),
        ],
    )
    def test_every_invalid_status_transition_is_rejected(
        self,
        auth_client,
        admin_user,
        sample_customer,
        sample_product,
        initial_status,
        action_endpoint,
    ):
        client = auth_client(admin_user)
        resp = client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 1}],
            },
            format="json",
        )
        order_id = resp.data["id"]

        if initial_status in (
            OrderStatus.CONFIRMED,
            OrderStatus.SHIPPED,
            OrderStatus.DELIVERED,
        ):
            assert client.post(f"/api/orders/{order_id}/confirm/").status_code == 200
        if initial_status in (OrderStatus.SHIPPED, OrderStatus.DELIVERED):
            assert client.post(f"/api/orders/{order_id}/ship/").status_code == 200
        if initial_status == OrderStatus.DELIVERED:
            assert client.post(f"/api/orders/{order_id}/deliver/").status_code == 200
        if initial_status == OrderStatus.CANCELLED:
            assert client.post(f"/api/orders/{order_id}/cancel/").status_code == 200

        history_count_before = OrderHistory.objects.filter(order_id=order_id).count()
        invalid_resp = client.post(f"/api/orders/{order_id}/{action_endpoint}/")
        assert invalid_resp.status_code == status.HTTP_409_CONFLICT
        assert invalid_resp.data["code"] == "invalid_status_transition"
        assert OrderHistory.objects.filter(order_id=order_id).count() == history_count_before

    def test_full_valid_lifecycle_and_audit_history_endpoint(
        self,
        auth_client,
        admin_user,
        sales_user,
        inventory_user,
        sample_customer,
        sample_product,
    ):
        sales_client = auth_client(sales_user)
        inv_client = auth_client(inventory_user)
        admin_client = auth_client(admin_user)

        order_id = sales_client.post(
            "/api/orders/",
            {
                "customer": sample_customer.id,
                "items": [{"product": sample_product.id, "quantity": 2}],
            },
            format="json",
        ).data["id"]

        assert sales_client.post(f"/api/orders/{order_id}/confirm/").status_code == 200
        assert inv_client.post(f"/api/orders/{order_id}/ship/").status_code == 200
        assert admin_client.post(f"/api/orders/{order_id}/deliver/").status_code == 200

        hist_resp = sales_client.get(f"/api/orders/{order_id}/history/")
        assert hist_resp.status_code == status.HTTP_200_OK
        assert [row["action"] for row in hist_resp.data] == [
            "created",
            "confirmed",
            "shipped",
            "delivered",
        ]
        assert hist_resp.data[0]["from_status"] is None
        assert hist_resp.data[1]["from_status"] == "DRAFT"
        assert hist_resp.data[1]["to_status"] == "CONFIRMED"
        assert hist_resp.data[2]["performed_by_username"] == "inventory_user"
        assert hist_resp.data[3]["performed_by_username"] == "admin_user"
