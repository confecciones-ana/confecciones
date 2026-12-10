
import json
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from uuid import UUID

import jwt
from django.conf import settings
from django.db import connection
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError


@dataclass
class SupabaseUser:
    id: str
    email: str | None = None
    claims: dict | None = None

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False


class SupabaseJWTAuthentication(BaseAuthentication):

    def authenticate(self, request):
        auth_header = get_authorization_header(request).split()

        if not auth_header:
            return None

        if len(auth_header) != 2 or auth_header[0].lower() != b"bearer":
            raise AuthenticationFailed("Formato de autorización inválido.")

        try:
            token = auth_header[1].decode("utf-8")
        except UnicodeDecodeError:
            raise AuthenticationFailed("Token inválido.")

        claims = self._verify_token(token)

        user_id = claims.get("sub")

        if not user_id:
            raise AuthenticationFailed("El token no contiene un identificador de usuario.")

        try:
            UUID(user_id)
        except (ValueError, TypeError, AttributeError):
            raise AuthenticationFailed("El identificador del usuario no es válido.")

        # Solo aceptamos tokens de usuarios autenticados de Supabase.
        if claims.get("role") != "authenticated":
            raise AuthenticationFailed("El token no corresponde a un usuario autenticado.")

        self._set_rls_context(claims)

        user = SupabaseUser(
            id=user_id,
            email=claims.get("email"),
            claims=claims,
        )

        return user, token

    def _verify_token(self, token):
        if not settings.SUPABASE_URL:
            raise AuthenticationFailed("Supabase no está configurado.")

        issuer = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1"

        try:
            header = jwt.get_unverified_header(token)
            algorithm = header.get("alg")

            if algorithm in ("ES256", "RS256"):
                jwks_url = f"{issuer}/.well-known/jwks.json"

                jwks_client = PyJWKClient(
                    jwks_url,
                    cache_jwk_set=True,
                    lifespan=600,
                )

                signing_key = jwks_client.get_signing_key_from_jwt(token)

                return jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["ES256", "RS256"],
                    audience="authenticated",
                    issuer=issuer,
                    leeway=30,
                )

            if algorithm == "HS256":
                return self._verify_legacy_token(token, issuer)

            raise AuthenticationFailed("Algoritmo de firma no permitido.")

        except AuthenticationFailed:
            raise
        except PyJWTError:
            raise AuthenticationFailed("El token es inválido o ha expirado.")
        except Exception:
            raise AuthenticationFailed("No fue posible verificar el token.")

    def _verify_legacy_token(self, token, issuer):
        """
        Para proyectos que todavía utilizan el JWT secret legado HS256.
        La firma se valida consultando Supabase Auth, nunca con una
        clave secreta almacenada en Django.
        """
        if not settings.SUPABASE_PUBLISHABLE_KEY:
            raise AuthenticationFailed("Falta configurar la clave pública de Supabase.")

        url = f"{issuer}/user"

        request = urllib.request.Request(
            url,
            headers={
                "apikey": settings.SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
            },
            method="GET",
        )

        try:
            with urllib.request.urlopen(request, timeout=8) as response:
                if response.status != 200:
                    raise AuthenticationFailed("Token rechazado por Supabase.")

        except urllib.error.HTTPError:
            raise AuthenticationFailed("El token no es válido.")
        except urllib.error.URLError:
            raise AuthenticationFailed("No fue posible contactar con Supabase Auth.")

        # Supabase ya validó la firma consultando /user.
        # Decodificamos las claims para establecer el contexto RLS.
        claims = jwt.decode(
            token,
            options={
                "verify_signature": False,
                "verify_exp": False,
                "verify_aud": False,
                "verify_iss": False,
            },
        )

        if claims.get("iss") != issuer:
            raise AuthenticationFailed("Emisor del token incorrecto.")

        if claims.get("aud") != "authenticated":
            raise AuthenticationFailed("Audiencia del token incorrecta.")

        if not isinstance(claims.get("exp"), (int, float)):
            raise AuthenticationFailed("El token no tiene una expiración válida.")

        if claims["exp"] <= time.time():
            raise AuthenticationFailed("El token ha expirado.")

        return claims

    def _set_rls_context(self, claims):
        """
        Establece la identidad dentro de la transacción actual.
        El middleware debe haber abierto la transacción antes.
        """
        if not connection.in_atomic_block:
            raise AuthenticationFailed("No existe un contexto transaccional seguro.")

        with connection.cursor() as cursor:
            cursor.execute('SET LOCAL ROLE "authenticated"')

            cursor.execute(
                "SELECT set_config('request.jwt.claims', %s, true)",
                [json.dumps(claims)],
            )

            cursor.execute(
                "SELECT set_config('request.jwt.claim.sub', %s, true)",
                [claims["sub"]],
            )

    def authenticate_header(self, request):
        return "Bearer"
