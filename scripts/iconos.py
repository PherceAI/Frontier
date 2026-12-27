"""Genera los iconos PNG de la PWA a partir del mismo dibujo que public/icono-v3.svg: una T que es una torre, con su luz, sobre el naranja.
Si el dibujo cambia, sube la versión del nombre: los teléfonos guardan el ícono viejo."""
from PIL import Image, ImageDraw

def icono(lado):
    g = Image.new('RGB', (2048, 2048), '#dd2f06')
    d = ImageDraw.Draw(g)
    d.ellipse([230 * 4, 96 * 4, 282 * 4, 148 * 4], '#ffffff')
    d.rounded_rectangle([112 * 4, 172 * 4, 400 * 4, 256 * 4], 128, '#ffffff')
    d.rounded_rectangle([214 * 4, 274 * 4, 298 * 4, 406 * 4], 128, '#ffffff')
    return g.resize((lado, lado), Image.LANCZOS)

for nombre, lado in (('icono-192', 192), ('icono-512', 512), ('apple-touch-icon', 180)):
    icono(lado).save(f'public/{nombre}-v3.png')
