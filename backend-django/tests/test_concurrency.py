from decimal import Decimal
import threading

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import connections
from django.test import TransactionTestCase

from apps.catalog.models import Product
from apps.catalog.services import adjust_product_stock
from apps.core.exceptions import InsufficientStockError, InvalidStockAdjustmentError
from apps.core.permissions import ROLE_ADMIN, ROLE_SALES
from apps.customers.models import Customer
from apps.orders.models import OrderHistory, OrderStatus
from apps.orders.services import confirm_order, create_order

User = get_user_model()


class OrderConcurrencyTests(TransactionTestCase):
    def setUp(self):
        admin_group, _ = Group.objects.get_or_create(name=ROLE_ADMIN)
        sales_group, _ = Group.objects.get_or_create(name=ROLE_SALES)

        self.user_a = User.objects.create_user(username="conc_a", password="Pass1234!")
        self.user_a.groups.add(sales_group)

        self.user_b = User.objects.create_user(username="conc_b", password="Pass1234!")
        self.user_b.groups.add(sales_group)

        self.admin = User.objects.create_user(username="conc_admin", password="Pass1234!")
        self.admin.groups.add(admin_group)

        self.customer = Customer.objects.create(
            name="Concurrency Buyer",
            email="concurrency@buyer.com",
            is_active=True,
        )
        self.product = Product.objects.create(
            name="Limited Stock Item",
            sku="CONC-5",
            category="Hardware",
            unit_price=Decimal("50.00"),
            stock_quantity=5,
            reorder_level=1,
            is_active=True,
        )

    def test_parallel_confirmations_competing_for_limited_stock(self):
        """
        Product stock is 5. Two threads confirm two orders of 4 units simultaneously.
        Exactly one must succeed and one must fail with InsufficientStockError.
        """
        order_a = create_order(
            customer_ref=self.customer.id,
            items_data=[{"product": self.product.id, "quantity": 4}],
            user=self.user_a,
        )
        order_b = create_order(
            customer_ref=self.customer.id,
            items_data=[{"product": self.product.id, "quantity": 4}],
            user=self.user_b,
        )

        barrier = threading.Barrier(2)
        results: list[str] = []
        errors: list[Exception] = []
        lock = threading.Lock()

        def run_confirm(order_id: int, user):
            try:
                barrier.wait(timeout=5)
                confirm_order(order_id=order_id, user=user)
                with lock:
                    results.append("ok")
            except Exception as exc:
                with lock:
                    errors.append(exc)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=run_confirm, args=(order_a.id, self.user_a))
        t2 = threading.Thread(target=run_confirm, args=(order_b.id, self.user_b))
        t1.start()
        t2.start()
        t1.join(timeout=15)
        t2.join(timeout=15)

        self.assertEqual(len(results), 1, f"Expected 1 success, got results={results}, errors={errors}")
        self.assertEqual(len(errors), 1, f"Expected 1 failure, got results={results}, errors={errors}")
        self.assertIsInstance(errors[0], InsufficientStockError)

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 1)

        order_a.refresh_from_db()
        order_b.refresh_from_db()
        self.assertEqual(
            sorted([order_a.status, order_b.status]),
            [OrderStatus.CONFIRMED, OrderStatus.DRAFT],
        )

    def test_parallel_confirmations_of_same_order_deduct_stock_once(self):
        """Two threads confirming the exact same order deduct stock once and write 1 audit row."""
        order = create_order(
            customer_ref=self.customer.id,
            items_data=[{"product": self.product.id, "quantity": 3}],
            user=self.user_a,
        )

        barrier = threading.Barrier(2)
        errors: list[Exception] = []
        lock = threading.Lock()

        def run_confirm():
            try:
                barrier.wait(timeout=5)
                confirm_order(order_id=order.id, user=self.user_a)
            except Exception as exc:
                with lock:
                    errors.append(exc)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=run_confirm)
        t2 = threading.Thread(target=run_confirm)
        t1.start()
        t2.start()
        t1.join(timeout=15)
        t2.join(timeout=15)

        self.assertEqual(errors, [])
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 2)
        self.assertEqual(
            OrderHistory.objects.filter(order=order, action="confirmed").count(),
            1,
        )

    def test_parallel_stock_adjustments_never_go_negative(self):
        """Two threads try to subtract 4 units each from stock=5; exactly one succeeds."""
        barrier = threading.Barrier(2)
        results: list[int] = []
        errors: list[Exception] = []
        lock = threading.Lock()

        def run_adjust():
            try:
                barrier.wait(timeout=5)
                adj = adjust_product_stock(
                    product_id=self.product.id,
                    change_quantity=-4,
                    reason="Concurrent write-off",
                    user=self.admin,
                )
                with lock:
                    results.append(adj.new_quantity)
            except Exception as exc:
                with lock:
                    errors.append(exc)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=run_adjust)
        t2 = threading.Thread(target=run_adjust)
        t1.start()
        t2.start()
        t1.join(timeout=15)
        t2.join(timeout=15)

        self.assertEqual(len(results), 1)
        self.assertEqual(len(errors), 1)
        self.assertIsInstance(errors[0], InvalidStockAdjustmentError)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 1)
