
from django.db import DatabaseError
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status

from .permissions import user_is_owner


class AuthHealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({
            "success": True,
            "message": "Módulo de autenticación disponible.",
        })


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            is_admin = user_is_owner()

            return Response({
                "success": True,
                "user": {
                    "id": request.user.id,
                    "email": request.user.email,
                    "role": "administradora" if is_admin else "cliente",
                    "is_authenticated": True,
                    "is_admin": is_admin,
                },
            })

        except DatabaseError:
            return Response(
                {
                    "success": False,
                    "message": "No fue posible consultar los permisos del usuario.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
