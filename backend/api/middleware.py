import json

from django.db import connection, transaction


class SupabaseRLSContextMiddleware:
    """
    Abre una transacción para cada petición /api/.

    Por defecto, la petición utiliza el rol anon.
    Si SupabaseJWTAuthentication valida un JWT, cambia
    el rol y las claims a authenticated.

    SET LOCAL evita que la identidad de una petición
    se filtre a otra cuando se reutiliza una conexión.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not request.path.startswith("/api/"):
            return self.get_response(request)

        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute('SET LOCAL ROLE "anon"')
                cursor.execute(
                    "SELECT set_config('request.jwt.claims', %s, true)",
                    [json.dumps({"role": "anon"})],
                )
                cursor.execute(
                    "SELECT set_config('request.jwt.claim.sub', '', true)"
                )

            return self.get_response(request)