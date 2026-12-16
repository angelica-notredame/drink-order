# -*- coding: utf-8 -*-
"""棚卸し表（G1/G2/G3）A4 PDF 生成。四隅にフィデューシャルマーカー。"""
import json, math
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FONT = "/usr/local/lib/python3.13/site-packages/japanize_matplotlib/fonts/ipaexg.ttf"
pdfmetrics.registerFont(TTFont("JP", FONT))

W, H = A4
ML = MR = 14*mm
MT = 12*mm
MB = 12*mm
ROW = 9*mm
HEADROW = 8*mm

data = json.load(open("/home/claude/tana/items.json", encoding="utf-8"))
SHEETS = data["sheets"]        # {code: {"title":..,"locs":[{"id","name"}],"items":[{"name","unit","cat"}]}}

def fiducial(c, x, y, s=7*mm):
    """■の中に白い□。手書き文字と混同しない。"""
    c.setFillColorRGB(0,0,0); c.rect(x, y, s, s, stroke=0, fill=1)
    c.setFillColorRGB(1,1,1); c.rect(x+s*0.3, y+s*0.3, s*0.4, s*0.4, stroke=0, fill=1)
    c.setFillColorRGB(0,0,0)

def draw_markers(c):
    s = 7*mm; o = 9*mm
    for x, y in [(o, H-o-s), (W-o-s, H-o-s), (o, o), (W-o-s, o)]:
        fiducial(c, x, y, s)

def boxes(c, x, y, n, bw, bh, gap=1.2*mm):
    c.setLineWidth(0.7)
    for i in range(n):
        c.rect(x + i*(bw+gap), y, bw, bh, stroke=1, fill=0)
    return x + n*(bw+gap) - gap

def header(c, code, title, page, pages, locs):
    top = H - MT
    x = ML
    c.setFont("JP", 13); c.drawString(x, top-7*mm, "棚卸し表")
    x += pdfmetrics.stringWidth("棚卸し表", "JP", 13) + 4*mm
    c.setFont("JP", 22); c.drawString(x, top-8*mm, code)
    x += pdfmetrics.stringWidth(code, "JP", 22) + 4*mm
    c.setFont("JP", 13); c.drawString(x, top-7*mm, title)
    x += pdfmetrics.stringWidth(title, "JP", 13) + 5*mm
    c.setFont("JP", 10); c.drawString(x, top-7*mm, f"（{page} / {pages} ページ）")

    y = top - 20*mm
    c.setFont("JP", 10)
    c.drawString(ML, y+1.5*mm, "棚卸し日")
    x = ML + 20*mm
    c.setFont("JP", 11); c.drawString(x, y+1.5*mm, "20"); x += 6*mm
    x = boxes(c, x, y-1*mm, 2, 7*mm, 7*mm)
    c.setFont("JP", 10); c.drawString(x+1.5*mm, y+1.5*mm, "年"); x += 7*mm
    x = boxes(c, x, y-1*mm, 2, 7*mm, 7*mm)
    c.setFont("JP", 10); c.drawString(x+1.5*mm, y+1.5*mm, "月"); x += 7*mm
    x = boxes(c, x, y-1*mm, 2, 7*mm, 7*mm)
    c.setFont("JP", 10); c.drawString(x+1.5*mm, y+1.5*mm, "日")

    c.setFont("JP", 10)
    c.drawString(ML+104*mm, y+1.5*mm, "記入者 社員番号")
    boxes(c, ML+134*mm, y-1*mm, 6, 6*mm, 7*mm)

    y -= 10*mm
    c.setFont("JP", 9.5)
    c.drawString(ML, y, "数えた本数を枠の中に書く。空の棚は 0 と書く（斜線・空欄にしない）。訂正は二重線を引いて横に書き直す。")
    return y - 4*mm

def layout(code):
    s = SHEETS[code]
    nloc = len(s["locs"])
    namew, unitw = 62*mm, 10*mm
    usable = W - ML - MR
    cellw = (usable - namew - unitw) / nloc
    return namew, unitw, cellw

def avail_h(ytop):
    return ytop - MB - 6*mm - HEADROW

def pick_row(n, ytop):
    """1枚に収まるなら行高を詰めて1枚に。詰めすぎ（7.5mm未満）なら複数枚。"""
    a = avail_h(ytop)
    if n * ROW <= a:
        return ROW, 1
    h = a / n
    if h >= 7.5*mm:
        return h, 1
    return ROW, max(1, math.ceil(n / int(a // ROW)))

def draw_table(c, code, items, ytop, namew, unitw, cellw, locs, ROW):
    x0 = ML
    y = ytop - HEADROW
    # 見出し行
    c.setLineWidth(1.1)
    c.rect(x0, y, W-ML-MR, HEADROW, stroke=1, fill=0)
    c.setFont("JP", 10)
    c.drawString(x0+2*mm, y+2.6*mm, "品　目")
    c.drawCentredString(x0+namew+unitw/2, y+2.6*mm, "単位")
    for i, L in enumerate(locs):
        cx = x0 + namew + unitw + i*cellw
        c.setLineWidth(1.1); c.line(cx, y, cx, y+HEADROW)
        c.setFont("JP", 8.5)
        c.drawCentredString(cx+cellw/2, y+4.2*mm, L["id"])
        nm=L["name"]; fs=6.5
        while pdfmetrics.stringWidth(nm,"JP",fs) > cellw-1.5*mm and fs>4.6: fs-=0.3
        c.setFont("JP", fs)
        c.drawCentredString(cx+cellw/2, y+1.2*mm, nm)
    c.setLineWidth(1.1); c.line(x0+namew, y, x0+namew, y+HEADROW)
    c.line(x0+namew+unitw, y, x0+namew+unitw, y+HEADROW)

    prev_cat = None
    for r, it in enumerate(items):
        ry = y - (r+1)*ROW
        thick = (prev_cat is not None and it["cat"] != prev_cat)
        c.setLineWidth(1.1 if thick else 0.4)
        c.line(x0, ry+ROW, W-MR, ry+ROW)
        prev_cat = it["cat"]
        # 枠
        c.setLineWidth(0.4)
        c.line(x0, ry, x0, ry+ROW); c.line(W-MR, ry, W-MR, ry+ROW)
        c.line(x0+namew, ry, x0+namew, ry+ROW)
        c.line(x0+namew+unitw, ry, x0+namew+unitw, ry+ROW)
        # 品目名（長ければ縮める）
        nm = it["name"]; fs = 10
        while pdfmetrics.stringWidth(nm, "JP", fs) > namew-4*mm and fs > 6.5:
            fs -= 0.5
        c.setFont("JP", fs)
        c.drawString(x0+2*mm, ry+2.9*mm, nm)
        c.setFont("JP", 8.5)
        c.drawCentredString(x0+namew+unitw/2, ry+3.0*mm, it["unit"])
        # 記入セル
        for i in range(len(locs)):
            cx = x0 + namew + unitw + i*cellw
            if i > 0:
                c.setLineWidth(0.4); c.line(cx, ry, cx, ry+ROW)
            bw, bh = cellw-2.6*mm, ROW-2.2*mm
            c.setLineWidth(0.8)
            c.rect(cx+(cellw-bw)/2, ry+1.1*mm, bw, bh, stroke=1, fill=0)
    bottom = y - len(items)*ROW
    c.setLineWidth(1.1); c.line(x0, bottom, W-MR, bottom)
    return bottom

def build(path):
    c = canvas.Canvas(path, pagesize=A4)
    for code in ["P1", "P2", "KS", "NS", "SD"]:
        s = SHEETS[code]
        namew, unitw, cellw = layout(code)
        # ヘッダーの高さは固定（header() の内訳と一致させる）
        ytop_est = H - MT - 34*mm
        n = len(s["items"])
        rowh, pages = pick_row(n, ytop_est)
        per = math.ceil(n / pages)

        idx = 0
        for p in range(pages):
            chunk = s["items"][idx:idx+per]; idx += per
            draw_markers(c)
            ytop = header(c, code, s["title"], p+1, pages, s["locs"])
            draw_table(c, code, chunk, ytop, namew, unitw, cellw, s["locs"], rowh)
            c.setFont("JP", 7.5)
            c.drawString(ML+10*mm, MB-1*mm, f"アンジェリカノートルダム ドリンク棚卸し表 {code}-{p+1}  v2.0　／　記入後、この紙をそのまま撮影してアプリに取り込む")
            c.showPage()
    c.save()

build("/home/claude/tana/棚卸し表_v2.0.pdf")
print("done")
