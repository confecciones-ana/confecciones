
from django.db import connection
from rest_framework.permissions import BasePermission


def user_is_owner():
    """
    Comprueba el rol de administradora mediante
    la función is_owner() existente en Supabase.
    """
    with connection.cursor() as cursor:
        cursor.execute("SELECT public.is_owner()")
        result = cursor.fetchone()

    return bool(result and result[0])


class IsOwner(BasePermission):
    message = "No tienes permisos para realizar esta operación."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        return user_is_owner()
