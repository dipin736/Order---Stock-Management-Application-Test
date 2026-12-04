import logging
from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.db import IntegrityError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
    NotAuthenticated,
    NotFound,
    PermissionDenied,
    ValidationError,
)
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


class DomainError(APIException):
    """Base exception for domain and business-rule failures."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "domain_error"
    default_detail = "The request violates a business rule."

    def __init__(
        self,
        message: str | None = None,
        code: str | None = None,
        details: Any = None,
        status_code: int | None = None,
    ):
        self.error_code = code or self.default_code
        self.error_message = message or str(self.default_detail)
        self.error_details = details
        if status_code is not None:
            self.status_code = status_code
        super().__init__(detail=self.error_message, code=self.error_code)


class InsufficientStockError(DomainError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "insufficient_stock"
    default_detail = "Not enough stock to confirm the order."


class InvalidStatusTransitionError(DomainError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "invalid_status_transition"
    default_detail = "Order status transition is not allowed."


class NonDraftOrderEditError(DomainError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "order_not_draft"
    default_detail = "Only orders in DRAFT status can be modified."


class InactiveEntityError(DomainError):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "inactive_entity"
    default_detail = "Inactive customer or product cannot be used in an order."


class InvalidStockAdjustmentError(DomainError):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid_stock_adjustment"
    default_detail = "Invalid stock adjustment."


def _extract_first_message(detail: Any) -> str:
    """Extract a readable summary string from nested DRF validation structures."""
    if isinstance(detail, dict):
        for value in detail.values():
            msg = _extract_first_message(value)
            if msg:
                return msg
    elif isinstance(detail, list) and detail:
        return _extract_first_message(detail[0])
    elif detail is not None:
        return str(detail)
    return "Validation failed."


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    """Return consistent JSON error envelopes for all API errors without raw tracebacks."""
    if isinstance(exc, DomainError):
        payload: dict[str, Any] = {
            "code": exc.error_code,
            "message": exc.error_message,
        }
        if exc.error_details is not None:
            payload["details"] = exc.error_details
        return Response(payload, status=exc.status_code)

    if isinstance(exc, Http404):
        exc = NotFound("Requested resource was not found.")
    elif isinstance(exc, DjangoPermissionDenied):
        exc = PermissionDenied("You do not have permission to perform this action.")

    response = drf_exception_handler(exc, context)

    if response is not None:
        if isinstance(exc, (NotAuthenticated, AuthenticationFailed)):
            return Response(
                {
                    "code": "authentication_failed",
                    "message": _extract_first_message(response.data),
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if isinstance(exc, PermissionDenied):
            return Response(
                {
                    "code": "permission_denied",
                    "message": _extract_first_message(response.data),
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if isinstance(exc, NotFound):
            return Response(
                {
                    "code": "not_found",
                    "message": _extract_first_message(response.data),
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if isinstance(exc, ValidationError):
            return Response(
                {
                    "code": "validation_error",
                    "message": _extract_first_message(response.data),
                    "details": response.data,
                },
                status=response.status_code,
            )

        if isinstance(exc, APIException):
            code = getattr(exc, "default_code", "api_error")
            return Response(
                {
                    "code": str(code),
                    "message": _extract_first_message(response.data),
                    "details": response.data,
                },
                status=response.status_code,
            )

    if isinstance(exc, IntegrityError):
        logger.warning("Database integrity error handled safely: %s", exc)
        return Response(
            {
                "code": "conflict",
                "message": "The operation conflicts with an existing record or database constraint.",
            },
            status=status.HTTP_409_CONFLICT,
        )

    logger.exception("Unhandled API exception", exc_info=exc)
    return Response(
        {
            "code": "internal_error",
            "message": "An unexpected error occurred.",
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
