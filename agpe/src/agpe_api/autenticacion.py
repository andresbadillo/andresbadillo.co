"""Validación del JWT de Supabase Auth con las llaves públicas del proyecto (JWKS).

El proyecto firma con ES256 (llaves asimétricas): la API solo necesita la llave pública, que
descarga de ``/auth/v1/.well-known/jwks.json`` y guarda en memoria. Se exige:

- firma válida con una llave del JWKS (``kid``), algoritmo ES256 o RS256;
- ``aud = authenticated`` y ``iss`` = emisor del proyecto;
- ``exp`` vigente y ``sub`` con un UUID;
- ``role = authenticated`` (descarta tokens de servicio o anónimos).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

import jwt

ALGORITMOS = ["ES256", "RS256"]
AUDIENCIA = "authenticated"
MARGEN_RELOJ_S = 30
"""Tolerancia entre el reloj del servidor y el de Supabase."""


class ErrorAutenticacion(Exception):
    """Token ausente, vencido o inválido. El mensaje es apto para el usuario."""


class LlavesNoDisponibles(RuntimeError):
    """No se pudo descargar el JWKS: es un fallo del servicio, no de la sesión del usuario."""


@dataclass(frozen=True)
class Usuario:
    id: UUID
    correo: str | None


ResolverLlave = Callable[[str], object]
"""Recibe el token y devuelve la llave pública con la que se verifica."""


def resolver_jwks(url_jwks: str) -> ResolverLlave:
    """Llaves del JWKS del proyecto, con caché en memoria (sobrevive entre peticiones calientes)."""
    cliente = jwt.PyJWKClient(url_jwks, cache_keys=True, lifespan=3600, timeout=10)

    def resolver(token: str) -> object:
        return cliente.get_signing_key_from_jwt(token).key

    return resolver


class VerificadorJWT:
    def __init__(self, emisor: str, resolver: ResolverLlave):
        self._emisor = emisor
        self._resolver = resolver

    def verificar(self, token: str) -> Usuario:
        if not token:
            raise ErrorAutenticacion("Falta la sesión. Vuelve a ingresar.")
        try:
            llave = self._resolver(token)
            datos = jwt.decode(
                token,
                key=llave,
                algorithms=ALGORITMOS,
                audience=AUDIENCIA,
                issuer=self._emisor,
                leeway=MARGEN_RELOJ_S,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
        except jwt.PyJWKClientConnectionError as error:
            raise LlavesNoDisponibles("No se pudieron leer las llaves de Supabase Auth.") from error
        except jwt.ExpiredSignatureError as error:
            raise ErrorAutenticacion("Tu sesión venció. Vuelve a ingresar.") from error
        except (jwt.PyJWTError, ValueError) as error:
            raise ErrorAutenticacion("La sesión no es válida. Vuelve a ingresar.") from error

        if datos.get("role") != AUDIENCIA:
            raise ErrorAutenticacion("La sesión no es válida. Vuelve a ingresar.")
        try:
            usuario_id = UUID(str(datos["sub"]))
        except ValueError as error:
            raise ErrorAutenticacion("La sesión no es válida. Vuelve a ingresar.") from error
        correo = datos.get("email")
        return Usuario(id=usuario_id, correo=correo if isinstance(correo, str) else None)


def token_de_cabecera(valor: str | None) -> str:
    """Extrae el token de ``Authorization: Bearer <token>``."""
    if not valor:
        return ""
    esquema, _, token = valor.partition(" ")
    return token.strip() if esquema.lower() == "bearer" else ""
