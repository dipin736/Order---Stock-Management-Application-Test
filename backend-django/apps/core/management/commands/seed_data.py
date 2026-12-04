from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Product
from apps.core.permissions import ALL_ROLES, ROLE_ADMIN, ROLE_INVENTORY, ROLE_SALES
from apps.customers.models import Customer
from apps.orders.models import Order
from apps.orders.services import confirm_order, create_order, ship_order

User = get_user_model()


class Command(BaseCommand):
    help = "Seed Django role groups, sample users, products, customers, and sample orders."

    @transaction.atomic
    def handle(self, *args, **options):
        groups = {role: Group.objects.get_or_create(name=role)[0] for role in ALL_ROLES}

        sample_users = [
            ("admin", "admin@wholesale.local", "AdminPass123!", "Alex", "Admin", ROLE_ADMIN),
            ("sales1", "sales1@wholesale.local", "SalesPass123!", "Sam", "Sales", ROLE_SALES),
            ("sales2", "sales2@wholesale.local", "SalesPass123!", "Sara", "Sales", ROLE_SALES),
            (
                "inventory1",
                "inventory1@wholesale.local",
                "InventoryPass123!",
                "Ian",
                "Inventory",
                ROLE_INVENTORY,
            ),
        ]

        users_by_name = {}
        for username, email, password, first, last, role in sample_users:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "first_name": first,
                    "last_name": last,
                    "is_staff": role == ROLE_ADMIN,
                },
            )
            if created:
                user.set_password(password)
                user.save()
            user.groups.set([groups[role]])
            users_by_name[username] = user

        sample_products = [
            {
                "sku": "EL-100",
                "name": "Industrial Barcode Scanner",
                "description": "Wireless 2D USB/Bluetooth warehouse scanner",
                "category": "Electronics",
                "unit_price": Decimal("89.50"),
                "stock_quantity": 45,
                "reorder_level": 10,
                "is_active": True,
            },
            {
                "sku": "PK-201",
                "name": "Heavy-Duty Shipping Boxes (25-Pack)",
                "description": "Double-wall corrugated cartons 18x14x12",
                "category": "Packaging",
                "unit_price": Decimal("42.00"),
                "stock_quantity": 120,
                "reorder_level": 25,
                "is_active": True,
            },
            {
                "sku": "PK-202",
                "name": "Thermal Shipping Labels (Roll of 500)",
                "description": "4x6 direct thermal adhesive labels",
                "category": "Packaging",
                "unit_price": Decimal("18.75"),
                "stock_quantity": 8,
                "reorder_level": 15,
                "is_active": True,
            },
            {
                "sku": "HW-305",
                "name": "Steel Pallet Jack",
                "description": "5500 lb capacity manual pallet truck",
                "category": "Warehouse Hardware",
                "unit_price": Decimal("420.00"),
                "stock_quantity": 5,
                "reorder_level": 2,
                "is_active": True,
            },
            {
                "sku": "OF-410",
                "name": "Legacy Dot-Matrix Printer",
                "description": "Discontinued manifest printer",
                "category": "Electronics",
                "unit_price": Decimal("199.99"),
                "stock_quantity": 3,
                "reorder_level": 5,
                "is_active": False,
            },
        ]

        products_by_sku = {}
        for pdata in sample_products:
            product = Product.objects.filter(sku__iexact=pdata["sku"]).first()
            if product is None:
                product = Product.objects.create(**pdata)
            products_by_sku[pdata["sku"]] = product

        sample_customers = [
            {
                "name": "Northstar Retail Group",
                "email": "purchasing@northstarretail.com",
                "phone": "+1-555-0140",
                "billing_address": "410 Commerce Ave, Chicago, IL 60607",
                "is_active": True,
            },
            {
                "name": "Summit Hardware Supply",
                "email": "orders@summithardware.com",
                "phone": "+1-555-0182",
                "billing_address": "88 Industrial Pkwy, Denver, CO 80216",
                "is_active": True,
            },
            {
                "name": "Closed Corner Mart",
                "email": "ap@closedcorner.com",
                "phone": "+1-555-0199",
                "billing_address": "12 Old Market Rd, Boston, MA 02108",
                "is_active": False,
            },
        ]

        customers_by_email = {}
        for cdata in sample_customers:
            customer = Customer.objects.filter(email__iexact=cdata["email"]).first()
            if customer is None:
                customer = Customer.objects.create(**cdata)
            customers_by_email[cdata["email"]] = customer

        if not Order.objects.exists():
            sales1 = users_by_name["sales1"]
            sales2 = users_by_name["sales2"]
            inventory1 = users_by_name["inventory1"]
            northstar = customers_by_email["purchasing@northstarretail.com"]
            summit = customers_by_email["orders@summithardware.com"]

            draft_order = create_order(
                customer_ref=northstar.id,
                items_data=[
                    {"product": products_by_sku["EL-100"].id, "quantity": 2},
                    {"product": products_by_sku["PK-201"].id, "quantity": 5},
                ],
                user=sales1,
            )

            confirmed_order = create_order(
                customer_ref=summit.id,
                items_data=[
                    {"product": products_by_sku["PK-202"].id, "quantity": 2},
                ],
                user=sales1,
            )
            confirm_order(order_id=confirmed_order.id, user=sales1)

            shipped_order = create_order(
                customer_ref=northstar.id,
                items_data=[
                    {"product": products_by_sku["HW-305"].id, "quantity": 1},
                ],
                user=sales2,
            )
            confirm_order(order_id=shipped_order.id, user=sales2)
            ship_order(order_id=shipped_order.id, user=inventory1)

            self.stdout.write(
                self.style.SUCCESS(
                    f"Seeded sample orders: {draft_order.order_number}, "
                    f"{confirmed_order.order_number}, {shipped_order.order_number}"
                )
            )

        self.stdout.write(self.style.SUCCESS("Seed data completed successfully."))
