/**
 * 発注書の出力  — 既存様式どおりのPDFを1本にまとめてDriveへ保存する
 *   1枚目: 飲料発注/在庫確認表（アルコール）
 *   2枚目: 飲料発注/在庫確認表（ソフトドリンク）
 *   3枚目: ND堺 パントリー発注書        （G1）
 *   4枚目: ND堺 ラウンジ・アフターラウンジ発注書（G2）
 *   5枚目: ND堺 サロンドリンク          （G3）
 *   6枚目: 発注書（中野外食サプライ 御中）
 */

const ALC_KEEP = ['高アルコール', '高アルコール（RTD）', '高アルコール（スパークリング）', '瓶ビール', '生樽'];

function esc(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function jpDate(d) { return Utilities.formatDate(d, 'Asia/Tokyo', 'M月d日'); }
function wareki(d) { return (d.getFullYear() - 2000) + '年' + Utilities.formatDate(d, 'Asia/Tokyo', 'M月d日'); }

/** 発注IDから、帳票に必要なデータを組み立てる */
function orderContext(orderId) {
  const orders = sheetData('発注').filter(r => String(r['発注ID']).indexOf(orderId) === 0);
  if (!orders.length) throw new Error('発注が見つかりません: ' + orderId);
  const items = sheetData('ドリンクマスタ');
  const stock = getStock();
  const created = new Date(orders[0]['作成日']);
  const win = orderWindow(created, 1);
  const yotei = sheetData('施行予定').filter(r => {
    const d = new Date(r['施行日']);
    return d >= win.from && d <= win.to && r['ステータス'] !== '中止';
  });
  const co = coefficients();
  const qty = {};
  orders.forEach(r => { qty[r['品目ID']] = (qty[r['品目ID']] || 0) + (Number(r['数量']) || 0); });

  const adults = yotei.reduce((s, r) => s + Number(r['大人人数'] || 0), 0);
  const children = yotei.reduce((s, r) => s + Number(r['子ども人数'] || 0), 0);

  const line = m => {
    const id = m['品目ID'];
    const cur = (stock.find(s => s.itemId === id) || {}).stock || 0;
    const need = Math.round((co[id] ? co[id].adult * adults + co[id].child * children : 0));
    const ord = qty[id] || 0;
    return { id: id, name: m['品目名'], unit: m['単位'], lot: Number(m['発注ロット']) || 1,
             stock: cur, need: need, order: ord, diff: cur + ord - need, m: m };
  };
  return {
    orderId: orderId, created: created, win: win,
    weddings: yotei.length, adults: adults, children: children, total: adults + children,
    lines: items.filter(m => isOn(m['有効'])).map(line),
    staffName: (sheetData('スタッフ').find(s =>
      String(s['社員番号']).padStart(6, '0') === String(orders[0]['操作者']).padStart(6, '0')) || {})['氏名'] || '',
  };
}

function zaikoTable(ctx, kind) {
  const rows = ctx.lines.filter(l => {
    const keep = String(l.m['保存区分']);
    if (keep === '消耗品') return false;          // おしぼり・ストロー等は飲料の鑑に載せない
    return kind === 'alc' ? ALC_KEEP.indexOf(keep) >= 0 : ALC_KEEP.indexOf(keep) < 0;
  });
  const body = rows.map(l => `<tr>
      <td class="nm">${esc(l.name)}</td><td class="cd">${esc(l.id)}</td>
      <td class="n">${l.stock}</td><td class="n">${l.need}</td>
      <td class="n bold">${l.order}</td><td class="n gray">${l.diff}</td>
      <td></td><td></td></tr>`).join('');
  const blanks = new Array(0).fill('<tr><td class="nm">&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
  return `
  <div class="page">
    <div class="ttl">■飲料発注/在庫確認表</div>
    <div class="sub">${wareki(ctx.created)}　担当者　${esc(ctx.staffName)}</div>
    <table class="hdr">
      <tr><td rowspan="2" class="c lbl">発注対象期間</td><td class="c">${jpDate(ctx.win.from)}</td>
          <td class="c">〜</td><td class="c">${jpDate(ctx.win.to)}</td>
          <td class="c">施行</td><td class="c">${ctx.weddings}件</td><td class="c">${ctx.total}名</td></tr>
      <tr><td colspan="3"></td><td class="c sm">イベント</td><td class="c">件</td><td class="c">名</td></tr>
    </table>
    <div class="note">※${kind === 'alc' ? 'アルコール飲料' : 'ソフトドリンク飲料'}　この確認表は、今までの発注書の鑑として添付し送付すること。</div>
    <table class="grid">
      <tr><th>飲料銘柄</th><th>コード</th><th>発注時<br>在庫数①</th><th>今週<br>必要総数②</th><th>今週<br>発注数③</th>
          <th>(①+③)-②<br>差異</th><th>バンケット<br>責任者</th><th>支配人</th></tr>
      ${body}${blanks}
    </table>
    <table class="sign"><tr><th>バンケット責任者</th><th>支配人</th><th>流通担当</th></tr>
      <tr><td></td><td></td><td></td></tr></table>
  </div>`;
}

function ndTable(ctx, groups, title, kamoku, fax) {
  const want = String(groups).split(',').map(x => x.trim());
  const inGroup = ctx.lines.filter(l =>
    String(l.m['棚卸し表'] || '').split(',').map(x => x.trim())
      .some(g => want.indexOf(g) >= 0));
  // パントリー発注書はトレーダー愛(S02)ぶんのみ。他社ぶんは各社宛の発注書にまとめる。
  const use = want.indexOf('P1') >= 0 ? inGroup.filter(l => String(l.m['発注先']) === 'S02') : inGroup;
  const body = use.map(l => `<tr>
      <td class="nm">${esc(l.name)}</td><td class="c">${esc(l.id)}</td>
      <td class="c">${esc(l.unit)}</td><td class="c">${l.lot}</td>
      <td class="c big">${l.order || ''}</td><td class="c"></td></tr>`).join('');
  const pad = new Array(2).fill('<tr><td class="nm">&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
  return `
  <div class="page">
    <div class="nd-ttl">${esc(title)}</div>
    <table class="ndhdr"><tr>
      <td>科目 ${esc(kamoku)}<br>FAX ${esc(fax)}</td>
      <td class="r">納品日　<span class="box">${jpDate(ctx.win.from)}</span><br>
                   要求番号　<span class="box">&nbsp;</span></td></tr></table>
    <table class="grid nd">
      <tr><th>品名</th><th>商品コード</th><th>単位</th><th>最小ロット</th><th>納品数</th><th>合計</th></tr>
      ${body}${pad}
    </table>
    <div class="r mt">発注者　ND堺　${esc(ctx.staffName)}</div>
  </div>`;
}

function supplierSheet(ctx) {
  const rows = ctx.lines.filter(l => String(l.m['発注先']) === 'S01' && l.order > 0);
  const body = rows.map((l, i) => `<tr>
      <td class="c">${i + 1}</td><td class="c">${esc(l.id)}</td>
      <td class="nm">${esc(l.name)}</td><td class="c big">${l.order}</td>
      <td class="c">${esc(l.unit)}</td></tr>`).join('');
  const pad = new Array(Math.max(0, 8 - rows.length)).fill('<tr><td></td><td></td><td class="nm">&nbsp;</td><td></td><td></td></tr>').join('');
  return `
  <div class="page">
    <div class="h1">発 注 書</div>
    <div class="r">発注No. <span class="box">${esc(ctx.orderId)}</span></div>
    <div class="to">中野外食サプライ　御中</div>
    <div class="sm">電話 072-279-2950　　FAX 072-279-2960</div>
    <div class="mt">【納品先】</div>
    <table class="grid2">
      <tr><td class="lbl">会　社</td><td>(株)日本セレモニー</td><td class="lbl">支店</td><td>ノートルダム堺</td></tr>
      <tr><td class="lbl">住　所</td><td colspan="3">堺市中区深井清水町1351-3</td></tr>
      <tr><td class="lbl">TEL</td><td>072-277-8014</td><td class="lbl">FAX</td><td>072-277-8037</td></tr>
    </table>
    <div class="mt">納品日　${jpDate(ctx.win.from)}</div>
    <table class="grid nd">
      <tr><th>No</th><th>コード</th><th>商 品 名</th><th>数量</th><th>単位</th></tr>
      ${body}${pad}
    </table>
    <div class="r mt">発注者　ND堺　${esc(ctx.staffName)}</div>
  </div>`;
}

const PDF_CSS = `
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: "Noto Sans JP","Hiragino Sans",sans-serif; font-size: 7.5pt; color:#000; line-height: 1.1; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .ttl { font-size: 12pt; font-weight: bold; margin-bottom: 2mm; }
  .h1 { font-size: 18pt; font-weight: bold; text-align:center; letter-spacing:.4em; margin-bottom:3mm; }
  .nd-ttl { font-size: 16pt; font-weight: bold; text-align:center; margin-bottom:4mm; }
  .sub { text-align: right; font-size: 9pt; border-bottom:1px solid #000; display:inline-block;
         float:right; margin-bottom:2mm; }
  .to { font-size: 13pt; font-weight:bold; text-decoration:underline; margin-top:3mm; }
  .sm { font-size: 8.5pt; } .r { text-align: right; } .c { text-align:center; }
  .mt { margin-top: 3mm; } .bold { font-weight:bold; } .gray { background:#f0f0f0; }
  .big { font-size: 12pt; font-weight: bold; }
  .box { border:1px solid #000; padding:1mm 6mm; display:inline-block; min-width:22mm; }
  table { border-collapse: collapse; width: 100%; clear: both; }
  .hdr td, .grid th, .grid td, .grid2 td, .sign th, .sign td, .ndhdr td {
    border: 1px solid #000; padding: 0.3mm 1.2mm; }
  .grid td.nm, .grid td.cd { white-space: nowrap; overflow: hidden; }
  .grid td.cd { text-align:center; width: 8%; font-size: 7pt; color:#444; }
  .ndhdr td { border:none; }
  .hdr .lbl { width: 28%; font-size: 10pt; }
  .grid th { background:#fff; font-size: 6.5pt; text-align:center; font-weight:normal; line-height:1.15; }
  .grid td.n { text-align: right; width: 8%; }
  .grid td.nm { width: 26%; }
  .grid.nd td.nm { width: 36%; }
  .grid2 td { padding: 1.5mm; } .grid2 .lbl { width: 14%; text-align:center; background:#fafafa; }
  .sign { width: 45%; margin-left: 55%; margin-top: 1mm; page-break-inside: avoid; }
  .sign th, .sign td { text-align:center; height: 6.5mm; font-weight:normal; }
  .grid { page-break-inside: auto; } .grid tr { page-break-inside: avoid; }
  .note { font-size: 8pt; margin: 1mm 0; }
</style>`;

/** 発注書PDFを作ってDriveに保存し、URLを返す */
function buildHacchusho(orderId) {
  const ctx = orderContext(orderId);
  const html = '<html><head><meta charset="utf-8">' + PDF_CSS + '</head><body>' +
    zaikoTable(ctx, 'alc') +
    zaikoTable(ctx, 'soft') +
    ndTable(ctx, 'P1,P2', 'ND堺　パントリー発注書', '81207 1-35-6 パントリー', '072-812-3290') +
    ndTable(ctx, 'KS', 'ND堺　ラウンジ・アフターラウンジ発注書', '81207 1-35-6 パントリー', '072-812-3290') +
    ndTable(ctx, 'NS,SD', 'ND堺　サロンドリンク', '81219 1-35-4', '072-812-3290') +
    supplierSheet(ctx) +
    '</body></html>';

  const name = '発注書_' + Utilities.formatDate(ctx.win.from, 'Asia/Tokyo', 'yyyyMMdd') + '_' + orderId + '.pdf';
  const pdf = Utilities.newBlob(html, 'text/html', name).getAs('application/pdf').setName(name);

  const folder = hacchushoFolder();
  const file = folder.createFile(pdf);
  SS().getSheetByName('ログ').appendRow([new Date(), '', '発注書出力', orderId + ' / ' + file.getUrl()]);
  return { url: file.getUrl(), name: name, fileId: file.getId() };
}

/**
 * 発注書をメールで送る。
 * 宛先はスクリプト プロパティ ORDER_MAIL_TO（カンマ区切りで複数可）。
 * 未設定なら送らない。送信に失敗しても発注そのものは成立させる。
 */
function mailHacchusho(orderId, doc) {
  const to = String(PROP().getProperty('ORDER_MAIL_TO') || '').trim();
  if (!to) return { sent: false, reason: '送信先（ORDER_MAIL_TO）が未設定です' };

  const ctx = orderContext(orderId);
  const f = d => Utilities.formatDate(d, 'Asia/Tokyo', 'M月d日');
  const lines = ctx.lines.filter(l => l.order > 0);

  const supName = {};
  sheetData('発注先マスタ').forEach(r => { supName[r['発注先ID']] = r['発注先名']; });
  const bySup = {};
  lines.forEach(l => {
    const sid = String(l.m['発注先'] || 'S00');
    (bySup[sid] = bySup[sid] || []).push(l);
  });

  let body = 'ドリンク発注書を送ります。\n\n';
  body += '発注対象期間　' + f(ctx.win.from) + '〜' + f(ctx.win.to) + '\n';
  body += '施行　' + ctx.weddings + '件　' + ctx.total + '名（大人' + ctx.adults + '・子ども' + ctx.children + '）\n';
  body += '発注ID　' + orderId + '\n';
  if (ctx.staffName) body += '作成者　' + ctx.staffName + '\n';
  body += '\n';
  Object.keys(bySup).sort().forEach(sid => {
    body += '■ ' + (supName[sid] || sid) + '（' + bySup[sid].length + '品目）\n';
    bySup[sid].forEach(l => { body += '　・' + l.name + '　' + l.order + l.unit + '\n'; });
    body += '\n';
  });
  body += '発注書PDF\n' + doc.url + '\n\n';
  body += '―――\n';
  body += 'このメールはドリンク発注アプリが自動で送信しています。\n';
  body += 'アプリ: https://angelica-notredame.github.io/drink-order/\n';

  const options = { name: 'ドリンク発注アプリ（アンジェリカノートルダム）' };
  const cc = String(PROP().getProperty('ORDER_MAIL_CC') || '').trim();
  if (cc) options.cc = cc;
  if (doc && doc.fileId) {
    try { options.attachments = [DriveApp.getFileById(doc.fileId).getBlob()]; } catch (e) {}
  }
  const subject = '【ドリンク発注】' + f(ctx.win.from) + '〜' + f(ctx.win.to) + '分　発注書（' +
                  ctx.weddings + '件 ' + ctx.total + '名）';

  MailApp.sendEmail(to, subject, body, options);
  SS().getSheetByName('ログ').appendRow([new Date(), '', '発注書メール送信', orderId + ' → ' + to]);
  return { sent: true, to: to, cc: cc || '', subject: subject,
           attached: !!(options.attachments && options.attachments.length) };
}

/** 送信設定の確認用。実際に1通送るので注意。 */
function testOrderMail() {
  const rows = sheetData('発注');
  if (!rows.length) { Logger.log('発注がありません'); return; }
  const id = String(rows[rows.length - 1]['発注ID']);
  const doc = buildHacchusho(id);
  Logger.log('残りの送信可能通数: ' + MailApp.getRemainingDailyQuota());
  Logger.log(JSON.stringify(mailHacchusho(id, doc), null, 2));
}

function hacchushoFolder() {
  const ss = DriveApp.getFileById(SS().getId());
  const parent = ss.getParents().hasNext() ? ss.getParents().next() : DriveApp.getRootFolder();
  const it = parent.getFoldersByName('発注書');
  return it.hasNext() ? it.next() : parent.createFolder('発注書');
}

/** エディタから最新の発注で発注書PDFを出し直す（レイアウト確認用） */
function rebuildLatestHacchusho() {
  const rows = sheetData('発注');
  if (!rows.length) { Logger.log('発注がありません'); return; }
  const id = String(rows[rows.length - 1]['発注ID']);
  const r = buildHacchusho(id);
  Logger.log('発注ID: ' + id);
  Logger.log('PDF: ' + r.name);
  Logger.log(r.url);
  return r;
}
