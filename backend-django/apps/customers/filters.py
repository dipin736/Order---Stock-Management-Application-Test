import django_filters

from apps.customers.models import Customer


class CustomerFilter(django_filters.FilterSet):
    is_active = django_filters.BooleanFilter()

    class Meta:
        model = Customer
        fields = ("is_active",)
