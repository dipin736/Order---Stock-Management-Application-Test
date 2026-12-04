from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from apps.core.permissions import CustomerPermission
from apps.customers.filters import CustomerFilter
from apps.customers.models import Customer
from apps.customers.serializers import CustomerSerializer


@extend_schema_view(
    list=extend_schema(tags=["Customers"], summary="List customers with search and filters"),
    retrieve=extend_schema(tags=["Customers"], summary="Retrieve a customer"),
    create=extend_schema(tags=["Customers"], summary="Create a customer"),
    update=extend_schema(tags=["Customers"], summary="Update a customer"),
    partial_update=extend_schema(tags=["Customers"], summary="Partially update a customer"),
    destroy=extend_schema(tags=["Customers"], summary="Deactivate a customer"),
)
class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [IsAuthenticated, CustomerPermission]
    filterset_class = CustomerFilter
    search_fields = ["name", "email", "phone"]
    ordering_fields = ["created_at", "name", "email"]
    ordering = ["-created_at", "-id"]

    def perform_destroy(self, instance: Customer) -> None:
        if instance.is_active:
            instance.is_active = False
            instance.save(update_fields=["is_active"])
