# Flujo de n8n: búsqueda de posts por palabras clave

Flujo de [n8n](https://n8n.io/) para aprender lo básico: recibe un usuario y unas palabras clave por webhook, busca sus posts en [JSONPlaceholder](https://jsonplaceholder.typicode.com/), los filtra por título y, si hay coincidencias, envía un único correo con todas.

## Cómo funciona

```text
Webhook → Validate input → IF valid input ─ no → Respond invalid input (400)
                                          └ sí → Get Posts by userId → Filter by keywords → IF any match
IF any match ─ sí → Send Email → Respond matches (200)
             └ no → Respond no matches (200)
```

1. **Webhook**: recibe un `POST` en `/webhook/buscar-posts`, protegido con una cabecera secreta.
2. **Validate input**: comprueba que `userId` es un entero positivo y `keywords` una lista de 1 a 20 palabras.
3. **Get Posts by userId**: pide los posts de ese usuario a la API.
4. **Filter by keywords**: se queda con los títulos que contienen alguna palabra, sin distinguir mayúsculas, y devuelve un resumen `{ count, titles }`.
5. **IF any match**: si hay resultados envía el correo; en ambos casos responde con el resumen.

## Cómo usarlo

1. En n8n, crea un flujo vacío y elige **Import from File** en el menú `⋯`; selecciona `flujo.json`.
2. En el nodo **Webhook**, crea una credencial **Header Auth** con un nombre de cabecera (por ejemplo, `X-API-Key`) y un valor secreto.
3. En el nodo **Send Email**, crea la credencial **SMTP** de tu servidor y cambia `fromEmail` y `toEmail`, que son de ejemplo.
4. Activa el flujo y pruébalo:

```bash
curl -X POST http://localhost:5678/webhook/buscar-posts \
  -H "Content-Type: application/json" \
  -H "X-API-Key: tu-secreto" \
  -d '{"userId":1,"keywords":["sunt","qui","et"]}'
```

| Respuesta | Cuándo |
| --- | --- |
| `200` con `{"count": 2, "titles": [...]}` | Hay coincidencias; se ha enviado el correo |
| `200` con `{"count": 0, "titles": []}` | No hay coincidencias; no se envía nada |
| `400` con `{"error": "..."}` | Los datos no son válidos |
| `403` | Falta la cabecera secreta o no es correcta |

Las credenciales se guardan en n8n: no las añadas a `flujo.json`.

## Tests

`node --test` valida la estructura del JSON y ejecuta el código de los nodos, sin necesidad de n8n. GitHub Actions lo lanza en cada push y cada pull request.
