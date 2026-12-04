from decimal import Decimal

import pytest
from rest_framework import status

from apps.catalog.models import Product, StockAdjustment
from apps.customers.models import Customer


@pytest.mark.django_db
class TestProductValidationAndStockAdjustment:
    def test_sku_uniqueness_is_case_insensitive_and_trimmed(
        self, auth_client, admin_user, sample_product
    ):
        client = auth_client(admin_user)
        resp = client.post(
            "/api/products/",
            {
                "name": "Duplicate SKU",
                "sku": "  ab-100  ",
                "category": "Hardware",
                "unit_price": "15.00",
                "stock_quantity": 5,
                "reorder_level": 1,
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert resp.data["code"] == "validation_error"

    @pytest.mark.parametrize(
        "payload_override",
        [
            {"unit_price": "0.00"},
            {"unit_price": "-5.00"},
            {"unit_price": "12.345"},
            {"stock_quantity": -1},
            {"reorder_level": -2},
            {"name": "   "},
            {"sku": "   "},
        ],
    )
    def test_invalid_product_fields_rejected(
        self, auth_client, admin_user, payload_override
    ):
        client = auth_client(admin_user)
        payload = {
            "name": "Valid Name",
            "sku": "VALID-1",
            "category": "Tools",
            "unit_price": "19.99",
            "stock_quantity": 10,
            "reorder_level": 2,
        }
        payload.update(payload_override)
        resp = client.post("/api/products/", payload, format="json")
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert resp.data["code"] == "validation_error"

    def test_deactivate_product_and_no_hard_delete(
        self, auth_client, admin_user, sample_product
    ):
        client = auth_client(admin_user)
        delete_resp = client.delete(f"/api/products/{sample_product.id}/")
        assert delete_resp.status_code == status.HTTP_405_METHOD_NOT_ALLOWED

        deact_resp = client.post(f"/api/products/{sample_product.id}/deactivate/")
        assert deact_resp.status_code == status.HTTP_200_OK
        assert deact_resp.data["is_active"] is False

        sample_product.refresh_from_db()
        assert sample_product.is_active is False

    def test_manual_stock_adjustment_records_audit_and_rejects_negative_or_blank_reason(
        self, auth_client, inventory_user, sample_product
    ):
        client = auth_client(inventory_user)

        # Positive adjustment
        resp_add = client.post(
            f"/api/products/{sample_product.id}/adjust-stock/",
            {"change_quantity": 5, "reason": "Restock delivery"},
            format="json",
        )
        assert resp_add.status_code == status.HTTP_200_OK
        assert resp_add.data["previous_quantity"] == 20
        assert resp_add.data["change_quantity"] == 5
        assert resp_add.data["new_quantity"] == 25

        # Negative adjustment resulting in < 0 rejected
        resp_neg = client.post(
            f"/api/products/{sample_product.id}/adjust-stock/",
            {"change_quantity": -30, "reason": "Damaged goods"},
            format="json",
        )
        assert resp_neg.status_code == status.HTTP_400_BAD_REQUEST
        assert resp_neg.data["code"] == "invalid_stock_adjustment"

        # Blank reason rejected
        resp_blank = client.post(
            f"/api/products/{sample_product.id}/adjust-stock/",
            {"change_quantity": -1, "reason": "   "},
            format="json",
        )
        assert resp_blank.status_code == status.HTTP_400_BAD_REQUEST

        sample_product.refresh_from_db()
        assert sample_product.stock_quantity == 25
        assert StockAdjustment.objects.filter(product=sample_product).count() == 1


@pytest.mark.django_db
class TestCustomerValidation:
    def test_customer_email_uniqueness_is_case_insensitive(
        self, auth_client, sales_user, sample_customer
    ):
        client = auth_client(sales_user)
        resp = client.post(
            "/api/customers/",
            {"name": "Acme Duplicate", "email": "BUYER@ACME.COM"},
            format="json",
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert resp.data["code"] == "validation_error"

    def test_customer_soft_delete_deactivates(
        self, auth_client, admin_user, sample_customer
    ):
        client = auth_client(admin_user)
        resp = client.delete(f"/api/customers/{sample_customer.id}/")
        assert resp.status_code == status.HTTP_204_NO_CONTENT
        sample_customer.refresh_from_db()
        assert sample_customer.is_active is False
