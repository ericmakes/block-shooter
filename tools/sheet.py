"""Contact sheet: python3 -I sheet.py out.png cell cols file1 file2 ..."""
import sys, os
from PIL import Image, ImageDraw
out, cell, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
rows = (len(files) + cols - 1) // cols
W, H = cols * cell, rows * (cell + 14)
sheet = Image.new('RGB', (W, H), (120, 130, 150))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGBA')
    sc = min((cell - 6) / im.width, (cell - 6) / im.height, 4)
    im2 = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.LANCZOS)
    x, y = (i % cols) * cell, (i // cols) * (cell + 14)
    sheet.paste(im2, (x + (cell - im2.width) // 2, y + (cell - im2.height) // 2), im2)
    d.text((x + 2, y + cell), os.path.basename(f)[:-4][-22:] + ' %dx%d' % im.size, fill=(255, 255, 255))
sheet.save(out)
print(out, sheet.size)
