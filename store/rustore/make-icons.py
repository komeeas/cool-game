# Нарезает иконку игры на размеры Android и карточку RuStore.
# Запуск: python3 store/rustore/make-icons.py [исходник_1024.png]
# По умолчанию берёт assets/icon.png; лучше передать большой исходник из /home/user/art/icon.png.
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'assets/icon.png'
BG = (36, 88, 230)  # #2458e6, основной синий игры
RES = ROOT / 'android/app/src/main/res'
OUT = Path(__file__).resolve().parent

art = Image.open(SRC).convert('RGB')


def save(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)
    print(' ', path.relative_to(ROOT))


def resized(size):
    return art.resize((size, size), Image.LANCZOS)


def foreground(size):
    # Арт занимает 72% холста: остальное — прозрачное, под ним фон адаптивной иконки.
    # Так маска любого лаунчера не срежет капсулу сверху и снизу.
    small = resized(round(size * 0.72))
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(small, ((size - small.width) // 2, (size - small.height) // 2))
    return canvas


LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
ADAPTIVE = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}

print('Иконки лаунчера:')
for name, size in LEGACY.items():
    save(resized(size), RES / f'mipmap-{name}' / 'ic_launcher.png')
    save(resized(size), RES / f'mipmap-{name}' / 'ic_launcher_round.png')
for name, size in ADAPTIVE.items():
    save(foreground(size), RES / f'mipmap-{name}' / 'ic_launcher_foreground.png')
save(resized(512), OUT / 'icon-512.png')  # карточка RuStore: 512x512 без прозрачности

print('Заставки:')
for folder in RES.glob('drawable*'):
    splash = folder / 'splash.png'
    if not splash.exists():
        continue
    w, h = Image.open(splash).size
    canvas = Image.new('RGB', (w, h), BG)
    small = resized(round(min(w, h) * 0.62))
    canvas.paste(small, ((w - small.width) // 2, (h - small.height) // 2))
    save(canvas, splash)

bg = RES / 'values/ic_launcher_background.xml'
bg.write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
              '    <color name="ic_launcher_background">#2458e6</color>\n</resources>\n')
print('Фон адаптивной иконки: #2458e6')
