# -*- coding: utf-8 -*-
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph,
                                Spacer, Table, TableStyle, Image, KeepTogether)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

pdfmetrics.registerFont(TTFont("JP", "/usr/local/lib/python3.13/site-packages/japanize_matplotlib/fonts/ipaexg.ttf"))
W, H = A4
INK = colors.HexColor("#111111")
GRAY = colors.HexColor("#666666")
LINE = colors.HexColor("#333333")
BG = colors.HexColor("#f2f2f2")

def S(name, size, leading=None, **kw):
    kw.setdefault("textColor", INK)
    return ParagraphStyle(name, fontName="JP", fontSize=size,
                          leading=leading or size*1.65, **kw)

h1   = S("h1", 16, 22, spaceBefore=0, spaceAfter=4)
h2   = S("h2", 12.5, 18, spaceBefore=7*mm, spaceAfter=2.5*mm)
body = S("body", 9.5)
note = S("note", 8.5, 13, textColor=GRAY)
lead = S("lead", 10, 17)
stepn= S("stepn", 11, 14)
cap  = S("cap", 8.5, 12, textColor=GRAY)

story = []

def rule(w=0.8, color=LINE, space=2.5*mm):
    t = Table([[""]], colWidths=[W-40*mm], rowHeights=[0.1])
    t.setStyle(TableStyle([("LINEABOVE",(0,0),(-1,0),w,color)]))
    story.extend([Spacer(1, space), t, Spacer(1, space)])

def steps(rows):
    """[(番号, 見出し, 本文)] を縦に並べる"""
    data = []
    for n, t, d in rows:
        inner = [Paragraph(f"<b>{t}</b>", stepn)]
        if d: inner.append(Paragraph(d, body))
        data.append([Paragraph(f"<b>{n}</b>", S("n", 13, 16)), inner])
    t = Table(data, colWidths=[9*mm, W-49*mm])
    t.setStyle(TableStyle([
        ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("TOPPADDING",(0,0),(-1,-1),3.2*mm),
        ("BOTTOMPADDING",(0,0),(-1,-1),3.2*mm),
        ("LEFTPADDING",(0,0),(0,-1),0),
        ("LINEBELOW",(0,0),(-1,-2),0.4,colors.HexColor("#cccccc")),
    ]))
    story.append(t)

def box(title, lines, bg=BG):
    inner = [Paragraph(f"<b>{title}</b>", S("bt", 10, 14))]
    for l in lines:
        inner.append(Paragraph(l, S("bb", 9, 14)))
    t = Table([[inner]], colWidths=[W-40*mm])
    t.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1),bg),
        ("BOX",(0,0),(-1,-1),0.6,colors.HexColor("#bbbbbb")),
        ("TOPPADDING",(0,0),(-1,-1),3.5*mm),("BOTTOMPADDING",(0,0),(-1,-1),3.5*mm),
        ("LEFTPADDING",(0,0),(-1,-1),4*mm),("RIGHTPADDING",(0,0),(-1,-1),4*mm),
    ]))
    story.append(KeepTogether([Spacer(1,2*mm), t, Spacer(1,2*mm)]))

def grid(header, rows, widths):
    data = [[Paragraph(f"<b>{c}</b>", S("th",9,12)) for c in header]]
    for r in rows:
        data.append([Paragraph(c, S("td",9,13)) for c in r])
    t = Table(data, colWidths=widths)
    t.setStyle(TableStyle([
        ("GRID",(0,0),(-1,-1),0.5,colors.HexColor("#999999")),
        ("BACKGROUND",(0,0),(-1,0),BG),
        ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("TOPPADDING",(0,0),(-1,-1),2*mm),("BOTTOMPADDING",(0,0),(-1,-1),2*mm),
        ("LEFTPADDING",(0,0),(-1,-1),2.5*mm),("RIGHTPADDING",(0,0),(-1,-1),2.5*mm),
    ]))
    story.append(KeepTogether([Spacer(1,1.5*mm), t, Spacer(1,1.5*mm)]))

# ============ 1ページ目 ============
story.append(Paragraph("ドリンク発注アプリ　使い方", h1))
story.append(Paragraph("アンジェリカノートルダム　バンケット　／　v1.0（2026年12月）", note))
rule()

story.append(Paragraph(
  "棚のドリンクを数えて写真を撮ると、翌週の必要数を計算して発注書を作るアプリです。"
  "紙に書く作業はこれまでどおり。<b>紙をアプリで撮るところだけが新しい作業</b>です。", lead))

tbl = Table([[Image("qr.png", 34*mm, 34*mm),
   [Paragraph("<b>アプリを開く</b>", S("x",11,15)),
    Paragraph("スマホのカメラでQRを読み取る", body),
    Paragraph("https://angelica-notredame.github.io/drink-order/", note),
    Spacer(1,2*mm),
    Paragraph("<b>ログイン</b>", S("x",11,15)),
    Paragraph("自分の社員番号 6桁を入れるだけ。パスワードはありません。", body)]]],
   colWidths=[40*mm, W-80*mm])
tbl.setStyle(TableStyle([("VALIGN",(0,0),(-1,-1),"TOP"),
    ("LEFTPADDING",(0,0),(0,-1),0),("TOPPADDING",(0,0),(-1,-1),3*mm)]))
story.extend([Spacer(1,3*mm), tbl])

story.append(Paragraph("1週間のまわし方", h2))
grid(["いつ","やること","使うボタン"],
 [["披露宴が終わったあと（発注の前）","棚卸し表に数を書いて、アプリで撮る","棚卸し表を撮る"],
  ["月曜","発注予測を確認して、発注を確定する。発注書が6枚出るので印刷してFAX","発注予測・発注"],
  ["商品が届いたら","納品書を撮る。どの棚に何本入れるかが画面に出る","納品書を撮る"],
  ["予定が決まったら","施行予定表を撮る（翌週・翌々週ぶん）","施行予定表を撮る"]],
 [34*mm, 78*mm, 58*mm])

box("先に知っておくこと", [
 "・<b>発注は月曜。その週の土曜から翌週の金曜までが対象</b>です。",
 "・<b>棚卸しは発注より先</b>に済ませてください。数えた在庫がないと、必要数を正しく計算できません。",
 "・写真を撮ったあと、<b>読み取り結果を確認する画面</b>が必ず出ます。数字が違っていればその場で直せます。",
])

# ============ 棚卸し ============
story.append(Paragraph("1　棚卸し表を撮る", h2))
story.append(Paragraph("披露宴が終わったあと、発注より先にやります。", body))
steps([
 ("1","紙に数を書く",
  "棚卸し表は G1（披露宴会場）・G2（ラウンジ／アフターラウンジ）・G3（サロン）の3種類。G1は2枚あります。"
  "<b>空の棚は 0 と書いてください。</b>斜線や空欄にすると、数え忘れなのか在庫ゼロなのか区別がつきません。"),
 ("2","日付と社員番号を書く", "用紙の上にある「棚卸し日」と「記入者 社員番号」の枠を埋めます。"),
 ("3","アプリで撮る",
  "メニューから「棚卸し表を撮る」。<b>四隅の黒い四角が全部入るように、真上から</b>撮ってください。影は入っても大丈夫です。"
  "紙が複数枚あるときは1枚ずつ撮ります。"),
 ("4","読み取り結果を確認する",
  "数字が赤く出ている欄は、読み取れなかったか自信が低い欄です。紙を見ながら直してください。"
  "「未記入が◯か所あります」と出たら、その棚は数え忘れです。"),
 ("5","「この内容で確定する」を押す", "これで在庫が更新されます。"),
])

# ============ 発注 ============
story.append(Paragraph("2　発注予測・発注（権限のある人）", h2))
steps([
 ("1","「発注予測・発注」を開く",
  "対象期間（土〜金）、その週の施行件数・大人・子どもの人数が上に出ます。"),
 ("2","一覧を見る",
  "品目ごとに「必要」「在庫」「発注」「発注後」が並びます。<b>「発注」の数字は直接書き換えられます。</b>"
  "「期限上限で抑制」と赤く出ている品目は、消費期限を考えて発注量を自動で減らしたものです。"),
 ("3","「発注として確定する」を押す", "発注書のPDFが作られ、画面にリンクが出ます。"),
 ("4","印刷してFAXする",
  "6枚出ます。1〜2枚目が社内の在庫確認表（押印欄つき）、3〜5枚目がND堺の各発注書、6枚目が中野外食サプライ宛です。"),
])

story.append(Paragraph("3　納品書を撮る", h2))
steps([
 ("1","「納品待ち」で発注を選ぶ",
  "発注済みの一覧が出ます。該当の発注の「この発注の納品書を撮る」を押すと、発注した数と照合できます。"),
 ("2","納品書を撮る", "伝票全体が入るように。複数枚あるときは1枚ずつ。"),
 ("3","発注と違うところを確認する",
  "発注数と納品数が違う行はオレンジ色で出ます。欠品や数量違いはここで気づけます。"),
 ("4","どの棚に入れるかを確認する",
  "「どの棚に入れるか」の画面が出ます。<b>直近の消費量から棚ごとの振り分けを提案</b>しています。"
  "実際に入れた数と違うときは書き換えてください。"),
 ("5","「棚に入れた。入庫を確定する」を押す", ""),
])

story.append(Paragraph("4　施行予定表を撮る", h2))
story.append(Paragraph(
 "翌週・翌々週の施行日・挙式時間・大人／子どもの人数を専用の紙に書いて撮ります。"
 "この人数から必要量を計算しているので、<b>予定が変わったら撮り直してください</b>。"
 "紙には新郎新婦のお名前は書きません。日付・時間・人数だけです。", body))

story.append(Paragraph("5　現在の在庫を見る", h2))
story.append(Paragraph(
 "「現在の在庫」で、最新の棚卸しに入庫・出庫を足し引きした数が見られます。数えに行く前の確認に使えます。", body))

# ============ 撮影のコツ・困ったとき ============
story.append(Paragraph("うまく読み取れないとき", h2))
grid(["こうなったら","こうする"],
 [["数字がいくつも赤くなる","手ブレか暗さが原因のことが多いです。明るい場所で、紙を平らに置いて真上から撮り直してください。"],
  ["品目がごっそり抜けている","四隅の黒い四角が写っていない可能性があります。紙全体が入るように引いて撮ってください。"],
  ["0 と 6 が入れ替わる","数字の確認画面で直せます。手書きのクセが出やすいので、0 は少し大きめに書いてください。"],
  ["「社員番号が登録されていません」と出る","社員番号の登録がまだです。責任者に連絡してください。"],
  ["「発注担当者または管理者のみ」と出る","発注の操作をする権限がついていません。責任者に連絡してください。"],
  ["読み取りが遅い・止まる","混み合っていると時間がかかることがあります。少し待ってからもう一度撮ってください。"]],
 [48*mm, 122*mm])

box("やってはいけないこと", [
 "・<b>お客様のお名前が写った紙は撮らないでください。</b>このアプリが扱うのは日付・時間・人数・本数だけです。",
 "・写真は読み取りのために送られます。関係のない紙や画面を一緒に写さないでください。",
], bg=colors.HexColor("#fdecea"))

rule()
story.append(Paragraph("困ったとき・アプリの不具合　→　責任者　<b>南　誠人</b>　まで", lead))
story.append(Paragraph(
 "紙の様式を変えたいとき、品目を増やしたいとき、使いにくいところがあるときも同じです。運用しながら直していきます。", note))

# ============ 出力 ============
def footer(canv, doc):
    canv.saveState()
    canv.setFont("JP", 8); canv.setFillColor(GRAY)
    canv.drawString(20*mm, 12*mm, "ドリンク発注アプリ 使い方 v1.0　／　アンジェリカノートルダム")
    canv.drawRightString(W-20*mm, 12*mm, f"{doc.page}")
    canv.restoreState()

doc = BaseDocTemplate("ドリンク発注アプリ_使い方_v1.0.pdf", pagesize=A4,
                      leftMargin=20*mm, rightMargin=20*mm, topMargin=18*mm, bottomMargin=18*mm,
                      title="ドリンク発注アプリ 使い方 v1.0")
frame = Frame(20*mm, 18*mm, W-40*mm, H-36*mm, id="f", leftPadding=0, rightPadding=0,
              topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="p", frames=[frame], onPage=footer)])
doc.build(story)
print("manual ok")
