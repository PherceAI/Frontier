"""Genera los iconos PNG de la PWA a partir del mismo dibujo que public/icono.svg."""
from PIL import Image, ImageDraw

def icono(lado):
    g = Image.new('RGB', (2048, 2048), '#10233b')
    d = ImageDraw.Draw(g)
    for y, color in ((136, '#3fb27a'), (224, '#f0b429'), (312, '#3fb27a')):
        d.rounded_rectangle([112 * 4, y * 4, 400 * 4, (y + 64) * 4], 32, '#ffffff')
        d.rounded_rectangle([112 * 4, y * 4, 176 * 4, (y + 64) * 4], 32, color)
    return g.resize((lado, lado), Image.LANCZOS)

for nombre, lado in (('icono-192', 192), ('icono-512', 512), ('apple-touch-icon', 180)):
    icono(lado).save(f'public/{nombre}.png')
