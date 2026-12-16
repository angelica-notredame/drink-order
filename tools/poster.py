# -*- coding: utf-8 -*-
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FONT="/usr/local/lib/python3.13/site-packages/japanize_matplotlib/fonts/ipaexg.ttf"
pdfmetrics.registerFont(TTFont("JP", FONT))
W,H=A4
URL="https://angelica-notredame.github.io/drink-order/"

c=canvas.Canvas("アプリQR掲示用_A4.pdf", pagesize=A4)

# 見出し
c.setFont("JP",30); c.drawCentredString(W/2, H-34*mm, "ドリンク発注アプリ")
c.setFont("JP",13); c.drawCentredString(W/2, H-45*mm, "アンジェリカノートルダム　バンケット")
c.setLineWidth(1.2); c.line(28*mm, H-51*mm, W-28*mm, H-51*mm)

# QR
qs=105*mm
c.drawImage("qr.png", (W-qs)/2, H-51*mm-qs-12*mm, qs, qs)

c.setFont("JP",12)
c.drawCentredString(W/2, H-51*mm-qs-22*mm, "スマホのカメラで読み取ってください")
c.setFont("JP",9)
c.drawCentredString(W/2, H-51*mm-qs-30*mm, URL)

# ログイン案内
y=H-51*mm-qs-46*mm
c.setLineWidth(1); c.setFillColorRGB(0.96,0.96,0.96)
c.rect(28*mm, y-30*mm, W-56*mm, 30*mm, stroke=1, fill=1)
c.setFillColorRGB(0,0,0)
c.setFont("JP",15); c.drawCentredString(W/2, y-13*mm, "ログインは「自分の社員番号 6桁」だけ")
c.setFont("JP",10); c.drawCentredString(W/2, y-23*mm, "パスワードはありません。はじめてでも、番号を入れるだけで使えます。")

# ホーム画面に追加
y2=y-40*mm
c.setFont("JP",11)
c.drawString(32*mm, y2, "毎回QRを読むのが面倒なときは、ホーム画面に追加しておくと次からアイコンで開けます。")
c.setFont("JP",9.5)
c.drawString(36*mm, y2-7*mm, "iPhone　Safariで開く → 下の「共有」ボタン → ホーム画面に追加")
c.drawString(36*mm, y2-14*mm, "Android　Chromeで開く → 右上の「︙」 → ホーム画面に追加")

# 責任者
c.setLineWidth(1.2); c.line(28*mm, 34*mm, W-28*mm, 34*mm)
c.setFont("JP",11)
c.drawString(28*mm, 26*mm, "わからないときは　責任者　南　誠人　まで")
c.setFont("JP",8); c.drawRightString(W-28*mm, 26*mm, "v1.0　2026年12月")
c.showPage(); c.save()
print("poster ok")
