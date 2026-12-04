import django_filters
from django.db.models import F

from apps.catalog.models import Product


class ProductFilter(django_filters.FilterSet):
    is_active = django_filters.BooleanFilter()
    category = django_filters.CharFilter(field_name="category", lookup_expr="iexact")
    low_stock = django_filters.BooleanFilter(method="filter_low_stock")

    class Meta:
        model = Product
        fields = ("is_active", "category", "low_stock")

    def filter_low_stock(self, queryset, name, value):
        if value is True:
            return queryset.filter(stock_quantity__lte=F("reorder_level"))
        if value is False:
            return queryset.filter(stock_quantity__gt=F("reorder_level"))
        return queryset
