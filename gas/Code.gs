/**
 * アンジェリカノートルダム ドリンク発注アプリ v0.7 — GASバックエンド
 *
 * セットアップ:
 *  1. script.google.com で新規プロジェクトを作成し、このファイルと Hacchusho.gs を貼り付け
 *  2. プロジェクトの設定 > スクリプト プロパティに追加:
 *       SPREADSHEET_ID = ドリンク発注DB のID（URLの /d/ と /edit の間）
 *       GEMINI_API_KEY = AI Studioで発行したキー
 *       GEMINI_MODEL   = gemini-3.6-flash   （変更可）
 *  3. エディタで initSetup() を1回実行（不足シートの作成・初期化）
 *  4. デプロイ > 新しいデプロイ > ウェブアプリ
 *       実行ユーザー: 自分 ／ アクセス: 全員
 *  5. 発行されたURLを index.html の GAS_URL に設定
 */

const PROP = () => PropertiesService.getScriptProperties();
const SS = () => {
  const id = PROP().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID が未設定です（スクリプト プロパティ）');
  return SpreadsheetApp.openById(id);
};

// ============ シート定義 ============
const SHEETS = {
  'スタッフ':     ['社員番号', '氏名', '権限', '有効'],
  '保管場所マスタ': ['場所ID', '場所名', '棚卸し表', '列順', '備考', '有効'],
  '発注先マスタ':   ['発注先ID', '発注先名', '区分', '先方担当者', '連絡方法', '連絡先', '発注締め', 'リードタイム（日）', '備考', '有効'],
  'ドリンクマスタ': ['品目ID', '品目名', '単位', '棚卸し表', '発注先', '発注ロット', '発注担当者', '大人係数', '子ども係数', '安全在庫', '表示順', '有効', '保存区分', '許容在庫週数'],
  '施行予定':     ['施行日', '挙式時間', '会場', '大人人数', '子ども人数', '登録者', '登録日時', 'ステータス'],
  '棚卸し':       ['日時', '品目ID', '場所ID', '数量', '社員番号'],
  '入出庫':       ['日時', '種別', '品目ID', '場所ID', '数量', '社員番号', 'メモ'],
  '発注':         ['発注ID', '作成日', '発注先', '品目ID', '数量', '発注担当者', '状態', '操作者'],
  '消費実績':     ['期間開始', '期間終了', '品目ID', '消費量', '期間内大人', '期間内子ども'],
  '過去発注':     ['発注日', '発注先', '品目名', '品目ID', '数量', '単位', '取込日時', '取込者'],
  '過去納品':     ['納品日', '発注先', '品目名', '品目ID', '数量', '単位', '伝票番号', '取込日時', '取込者'],
  '商品コード対応': ['発注先', '先方商品コード', '伝票上の品名', '品目ID', '品目名（社内）', '入数', '備考'],
  '週次実績':     ['発注対象週', '施行件数', '帳票人数', '予定表大人', '予定表子ども'],
  'ログ':         ['日時', '社員番号', '操作', '詳細'],
};

function initSetup() {
  const ss = SS();
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
    }
  });
  // サンプルマスタ（品目リスト確定後に差し替え）
  // 保管場所マスタ（6か所。実際の呼び名に差し替える）
  const lm = ss.getSheetByName('保管場所マスタ');
  if (lm.getLastRow() === 1) {
    [
      ['R',  '（会場R）チャンバー', 'G1', 1, '個室型冷蔵庫', true],
      ['B',  '（会場B）チャンバー', 'G1', 2, '個室型冷蔵庫', true],
      ['V',  '（会場V）チャンバー', 'G1', 3, '個室型冷蔵庫', true],
      ['LG', 'ラウンジ',            'G2', 1, '', true],
      ['AL', 'アフターラウンジ',     'G2', 2, '', true],
      ['SL', 'サロン',              'G3', 1, '', true],
    ].forEach(r => lm.appendRow(r));
  }
  // 発注先マスタ
  const sm = ss.getSheetByName('発注先マスタ');
  if (sm.getLastRow() === 1) {
    [
      ['S01', '中野外食サプライ', '外部',     '', '', '', '', '', '', true],
      ['S02', 'トレーダー愛',     '系列会社', '', '', '', '', '', '', true],
    ].forEach(r => sm.appendRow(r));
  }
  // ドリンクマスタ（品目リスト確定後に差し替え）
  const dm = ss.getSheetByName('ドリンクマスタ');
  if (dm.getLastRow() === 1) {
    [
      ['380947', 'キリン 中瓶', '本', 'G1', 'S01', 20, '', 0.120, 0,     13, 1, true, '瓶ビール', 2.5],
      ['311000', 'コカコーラ 160ml', '本', 'G1,G3', 'S02', 30, '', 0.133, 0.394, 17, 2, true, 'ソフトドリンク', 2],
      ['539328', '強炭酸 500ml', '本', 'G1', 'S02', 24, '', 0.109, 0.190, 13, 3, true, 'ソフトドリンク', 2],
      ['285947', '赤ワイン（メルロー）750ml', '本', 'G1', 'S02', 6, '', 0.012, 0.104, 3, 4, true, '高アルコール', 10],
      ['330728', 'キリン生ビール樽15L', '樽', 'G1', 'S01', 1, '', 0.013, 0,     2, 5, true, '生樽', 1],
    ].forEach(r => dm.appendRow(r));
  }
  const st = ss.getSheetByName('スタッフ');
  if (st.getLastRow() === 1) {
    st.appendRow(['000001', '管理者（仮）', 'admin', true]);
  }
}

// ============ ルーター ============
function doPost(e) {
  let res;
  try {
    const req = JSON.parse(e.postData.contents);
    const emp = authEmp(req.empNo);
    if (!emp && req.action !== 'login') throw new Error('認証エラー：社員番号が登録されていません');
    switch (req.action) {
      case 'login':           res = login(req); break;
      case 'getMasters':      res = getMasters(); break;
      case 'ocr':             res = ocr(req); break;
      case 'submitYotei':     res = submitYotei(req, emp); break;
      case 'submitTanaoroshi':res = submitTanaoroshi(req, emp); break;
      case 'submitNouhin':    res = submitNouhin(req, emp); break;
      case 'submitKako':      res = submitKako(req, emp); break;
      case 'submitKakoNouhin':res = submitKakoNouhin(req, emp); break;
      case 'getStock':        res = getStock(); break;
      case 'getStocktakeSheets': res = getStocktakeSheets(); break;
      case 'getPutaway':      res = getPutaway(req); break;
      case 'getForecast':     res = requireOrder(emp) && getForecast(req); break;
      case 'confirmOrder':    res = requireOrder(emp) && confirmOrder(req, emp); break;
      case 'getHacchusho':    res = requireOrder(emp) && buildHacchusho(req.orderId); break;
      case 'getPending':      res = getPending(); break;
      default: throw new Error('不明なaction: ' + req.action);
    }
    if (emp) log(emp.no, req.action, '');
    return out({ ok: true, data: res });
  } catch (err) {
    return out({ ok: false, error: String(err.message || err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function requireAdmin(emp) {
  if (!emp || emp.role !== 'admin') throw new Error('この操作は管理者のみ可能です');
  return true;
}

/** 発注書を作れる権限（admin または order）。棚卸し・納品は全スタッフ可。 */
function requireOrder(emp) {
  if (!emp || (emp.role !== 'admin' && emp.role !== 'order')) {
    throw new Error('この操作は発注担当者または管理者のみ可能です');
  }
  return true;
}

// ============ 認証 ============
function authEmp(empNo) {
  if (!empNo) return null;
  const rows = sheetData('スタッフ');
  const hit = rows.find(r => String(r['社員番号']).padStart(6, '0') === String(empNo).padStart(6, '0') && isOn(r['有効']));
  return hit ? { no: String(empNo), name: hit['氏名'], role: hit['権限'] } : null;
}

function login(req) {
  const emp = authEmp(req.empNo);
  if (!emp) throw new Error('社員番号が登録されていないか、無効です');
  return emp;
}

// ============ ユーティリティ ============
/** チェックボックス(true) でも文字列 "TRUE"/"1" でも有効と判定する */
function isOn(v) {
  if (v === true) return true;
  if (v === false || v === '' || v === null || v === undefined) return false;
  const s = String(v).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes' || s === '有効' || s === '○';
}

function sheetData(name) {
  const sh = SS().getSheetByName(name);
  const v = sh.getDataRange().getValues();
  const head = v.shift();
  return v.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function log(empNo, action, detail) {
  SS().getSheetByName('ログ').appendRow([new Date(), empNo, action, detail]);
}

function getMasters() {
  const locs = sheetData('保管場所マスタ').filter(r => isOn(r['有効']))
    .sort((a, b) => (String(a['棚卸し表']).localeCompare(String(b['棚卸し表']))) || (a['列順'] - b['列順']));
  return {
    items: sheetData('ドリンクマスタ').filter(r => isOn(r['有効']))
      .sort((a, b) => a['表示順'] - b['表示順']),
    locations: locs,
    suppliers: sheetData('発注先マスタ').filter(r => isOn(r['有効'])),
  };
}

/** 棚卸し表（G1〜G3）ごとに、行＝品目・列＝場所のマトリクスを組み立てて返す。
 *  棚卸し表の印刷と、写真の読み取り結果の突き合わせに使う。 */
function stocktakeSheets() {
  // 棚の列は全シート共通（公式の棚卸表と同じ）。
  // どの棚にも置かれうるので、シートは品目側の「棚卸し表」だけで分ける。
  const locs = sheetData('保管場所マスタ').filter(r => isOn(r['有効']))
    .sort((a, b) => a['列順'] - b['列順']);
  const items = sheetData('ドリンクマスタ').filter(r => isOn(r['有効']))
    .sort((a, b) => a['表示順'] - b['表示順']);
  const columns = locs.map(l => ({ locId: l['場所ID'], locName: l['場所名'] }));
  const groups = [];
  items.forEach(i => String(i['棚卸し表']).split(',').map(x => x.trim()).forEach(g => {
    if (g && groups.indexOf(g) < 0) groups.push(g);
  }));
  return groups.map(g => ({
    group: g,
    columns: columns,
    rows: items.filter(i => String(i['棚卸し表']).split(',')
      .map(x => x.trim()).indexOf(g) >= 0),
  }));
}

function getStocktakeSheets() { return stocktakeSheets(); }

// ============ Gemini OCR ============
function ocr(req) {
  // req.docType: yotei | tanaoroshi | nouhin | hacchusho(過去発注書)
  // req.image: base64 (dataURLのヘッダなし), req.mime: image/jpeg など
  const key = PROP().getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY が未設定です');
  const model = PROP().getProperty('GEMINI_MODEL') || 'gemini-3.6-flash';

  const items = sheetData('ドリンクマスタ').filter(r => isOn(r['有効']));
  const locs = sheetData('保管場所マスタ');
  const itemList = items.map(r => `${r['品目ID']}: ${r['品目名']}（${r['単位']}）`).join('\n');
  const locList = locs.filter(r => isOn(r['有効']))
    .map(r => `${r['場所ID']}: ${r['場所名']}（棚卸し表${r['棚卸し表']}）`).join('\n');

  const prompts = {
    yotei: `これは結婚式場の「施行予定表」(様式 ANGELICA-YOTEI v2.1) の写真です。四隅に黒い正方形マーカーがあります。
各行は 施行日(月/日)・挙式時間(時:分)・会場・大人人数・子ども人数 の順に並びます。
会場は R・B・V の3つの小さな枠のうち、黒く塗りつぶされた1つを選んでください。塗りつぶしが判別できなければ null。
手書き数字を読み取り、次のJSONだけを返してください。
{"page":{"current":枚目,"total":枚中},"rows":[{"month":月,"day":日,"hour":時,"minute":分,"hall":"R or B or V or null","adults":大人人数,"children":子ども人数,"confidence":0-1}]}
空行は含めない。読み取りに自信がないマスは confidence を下げる。`,
    tanaoroshi: `これはアンジェリカノートルダムの「棚卸し表」の写真です。A4の印刷用紙に手書きで数量が記入されています。

用紙の構造:
- 四隅にある黒い四角（中に白い四角）は位置合わせ用のマーカー。数字ではないので無視する。
- 見出しは「棚卸し表 G1 披露宴会場（チャンバー）（1 / 2 ページ）」のような形。G1/G2/G3 が表の種類。
- その下に「棚卸し日 20□□年□□月□□日」と「記入者 社員番号 □□□□□□」の記入枠がある。
- 表は 左から [品目名（印刷）] [単位（印刷）] [棚ごとの記入枠]。棚の列見出しには場所ID（R/B/V/LG/AL/SL）と場所名が印刷されている。

読み取りのルール:
- 品目名は印刷されているので、下の品目マスタと突き合わせて品目IDを決める。印刷された行の順番どおりに返す。
- 枠の中の手書き数字だけを数量として読む。印刷文字は数量ではない。
- 手書きで 0 と書かれていれば 0。**何も書かれていない空欄は 0 ではなく null を返す**（記入漏れとして扱うため）。
- 二重線で消して横に書き直してある場合は、書き直した後の数字を採用する。
- 読み取りに自信がない枠は confidence を下げる。
- この写真に写っているページの行だけを返す。写っていない品目は含めない。

場所マスタ:
${locList}
品目マスタ:
${itemList}

JSONだけを返す:
{"group":"G1 or G2 or G3","page":"1/2 のような文字列 or null",
 "date":"YYYY-MM-DD or null","empNo":"6桁の社員番号 or null",
 "columns":["場所ID","場所ID"],
 "rows":[{"itemId":"品目ID","qty":{"場所ID":数量 or null},"confidence":0-1}]}`,
    nouhin: `これは酒販店の「納品書」の写真です。伝票番号・納品日・各行の商品コード・商品名・数量を抽出してください。
数量は「ケース」と「バラ」の欄に分かれています。ケース数×入数＋バラ数 を実本数として qty に入れ、
ケース数と入数が読み取れた場合は cases と perCase にも入れてください。
発注先は S01=中野外食サプライ（FAX 072-279-2960）/ S02=トレーダー愛（FAX 072-812-3290）。
JSONだけを返す:
{"date":"YYYY-MM-DD","supplier":"S01 or S02 or null","slipNo":"伝票番号",
 "rows":[{"supplierCode":"伝票の商品コード","rawName":"伝票上の品名","cases":ケース数,"perCase":入数,"qty":実本数,"unit":"単位","confidence":0-1}]}`,
    kakoNouhin: `これは過去の「納品書」です。納品日・発注先・伝票番号・品目名・数量・単位をすべて抽出してください。
発注先は次のいずれかに寄せる（判別できなければ null）: S01=中野外食サプライ、S02=トレーダー愛。
品目は下のマスタに最も近いものへマッピングし、該当しなければ itemId は null:
${itemList}
JSONだけを返す: {"date":"YYYY-MM-DD","supplier":"S01 or S02 or null","slipNo":"伝票番号 or null","rows":[{"itemId":"品目ID or null","rawName":"伝票上の品名","qty":数量,"unit":"単位","confidence":0-1}]}`,
    hacchusho: `これは過去の「発注書」です。発注日・発注先・品目名・数量・単位をすべて抽出してください。
発注先は次のいずれかに寄せる（判別できなければ null）: S01=中野外食サプライ、S02=トレーダー愛。
JSONだけを返す: {"date":"YYYY-MM-DD","supplier":"S01 or S02 or null","rows":[{"rawName":"品名","qty":数量,"unit":"単位","confidence":0-1}]}`,
  };

  const payload = {
    contents: [{
      parts: [
        { text: prompts[req.docType] },
        { inline_data: { mime_type: req.mime || 'image/jpeg', data: req.image } },
      ],
    }],
    generationConfig: { response_mime_type: 'application/json', temperature: 0 },
  };

  // キーは x-goog-api-key ヘッダーで渡す。
  // 2026年5月以降 AI Studio が発行する認証キー（AQ. で始まる）はヘッダー方式が必要で、
  // 従来の AIza キーでも同じ書き方で動く。
  const resp = UrlFetchApp.fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(payload), muteHttpExceptions: true }
  );
  if (resp.getResponseCode() !== 200) throw new Error('Gemini APIエラー: ' + resp.getContentText().slice(0, 300));
  const body = JSON.parse(resp.getContentText());
  const text = body.candidates[0].content.parts[0].text;
  const parsed = JSON.parse(text);

  // 納品書は、読み取った先方コード／品名を内部の品目IDへ自動で突き合わせる
  if ((req.docType === 'nouhin' || req.docType === 'kakoNouhin') && parsed.rows) {
    parsed.rows.forEach(r => {
      if (r.itemId) return;
      const m = mapSupplierItem(parsed.supplier || req.supplier, r.supplierCode, r.rawName);
      r.itemId = m.itemId; r.matchedBy = m.by;
    });
  }
  return parsed;
}

// ============ 登録系 ============
function submitYotei(req, emp) {
  const sh = SS().getSheetByName('施行予定');
  const now = new Date();
  const year = now.getFullYear();
  req.rows.forEach(r => {
    // 年またぎ: 記入月が現在より大きく離れて小さい場合は翌年
    let y = year;
    if (r.month < now.getMonth() + 1 - 6) y = year + 1;
    const d = `${y}-${pad2(r.month)}-${pad2(r.day)}`;
    const t = `${pad2(r.hour)}:${pad2(r.minute)}`;
    sh.appendRow([d, t, r.hall || '', r.adults, r.children, emp.no, now, '予定']);
  });
  return { saved: req.rows.length };
}

function submitTanaoroshi(req, emp) {
  const sh = SS().getSheetByName('棚卸し');
  // 紙に書かれた棚卸し日があればそれを使う。無ければ送信時刻。
  const stamp = req.date ? new Date(req.date + 'T12:00:00+09:00') : new Date();
  const rows = [];
  let skipped = 0;
  (req.rows || []).forEach(r => {
    // r.qty は {場所ID: 数量} のオブジェクト。null/空は未記入として保存しない。
    Object.keys(r.qty || {}).forEach(locId => {
      const v = r.qty[locId];
      if (v === null || v === undefined || v === '') { skipped++; return; }
      rows.push([stamp, r.itemId, locId, Number(v) || 0, emp.no]);
    });
  });
  if (rows.length) {
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  }
  recordConsumption(stamp);
  return { saved: rows.length, skipped: skipped };
}

function submitNouhin(req, emp) {
  const sh = SS().getSheetByName('入出庫');
  const now = new Date();
  let n = 0;
  req.rows.forEach(r => {
    if (r.alloc && Object.keys(r.alloc).length) {
      Object.keys(r.alloc).forEach(loc => {
        const q = Number(r.alloc[loc]) || 0;
        if (q === 0) return;
        sh.appendRow([now, '納品', r.itemId, loc, q, emp.no, r.rawName || '']);
        n++;
      });
    } else {
      sh.appendRow([now, '納品', r.itemId, '', Number(r.qty) || 0, emp.no, r.rawName || '']);
      n++;
    }
  });
  if (req.orderId) closeOrder(req.orderId);
  return { saved: n };
}

function submitKako(req, emp) {
  const sh = SS().getSheetByName('過去発注');
  const now = new Date();
  req.rows.forEach(r => sh.appendRow([
    req.date || '', req.supplier || r.supplier || '', r.rawName, r.itemId || '', r.qty, r.unit || '', now, emp.no]));
  return { saved: req.rows.length };
}

/** 過去の納品書を取り込む（時系列をさかのぼって蓄積する） */
function submitKakoNouhin(req, emp) {
  const sh = SS().getSheetByName('過去納品');
  const now = new Date();
  req.rows.forEach(r => sh.appendRow([
    req.date || '', req.supplier || r.supplier || '', r.rawName, r.itemId || '', r.qty, r.unit || '', req.slipNo || '', now, emp.no]));
  return { saved: req.rows.length };
}

function pad2(n) { return String(n).padStart(2, '0'); }

/** 発注を納品済にする */
function closeOrder(orderId) {
  const sh = SS().getSheetByName('発注');
  const v = sh.getDataRange().getValues();
  const head = v[0];
  const ci = head.indexOf('発注ID'), si = head.indexOf('状態');
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][ci]) === String(orderId) && v[i][si] === '発注済') {
      sh.getRange(i + 1, si + 1).setValue('納品済');
    }
  }
}

// ============ 在庫・消費・予測 ============
/** 品目×場所の最新棚卸しを集計し、品目ごとの合計在庫を返す。
 *  棚卸し表は3枚に分かれて日が前後しうるので、場所ごとに最新を取ってから足す。 */
function latestInventory() {
  const rows = sheetData('棚卸し');
  const perLoc = {};   // itemId -> locId -> {qty, at}
  rows.forEach(r => {
    const id = r['品目ID'], loc = r['場所ID'] || '-';
    const t = new Date(r['日時']);
    perLoc[id] = perLoc[id] || {};
    if (!perLoc[id][loc] || t > perLoc[id][loc].at) perLoc[id][loc] = { qty: Number(r['数量']) || 0, at: t };
  });
  const inv = {};
  Object.keys(perLoc).forEach(id => {
    let qty = 0, oldest = null;
    Object.keys(perLoc[id]).forEach(loc => {
      qty += perLoc[id][loc].qty;
      // 一番古い棚卸し時点以降の入出庫を足すので、基準は最も古い時刻にする
      if (!oldest || perLoc[id][loc].at < oldest) oldest = perLoc[id][loc].at;
    });
    inv[id] = { qty: qty, at: oldest || new Date(0), byLoc: perLoc[id] };
  });
  return inv;
}

/** 納品待ちの発注を返す（発注済のまま残っているもの） */
function getPending() {
  const rows = sheetData('発注').filter(r => r['状態'] === '発注済');
  const items = sheetData('ドリンクマスタ');
  const sup = sheetData('発注先マスタ');
  const byId = {};
  rows.forEach(r => {
    const id = r['発注ID'];
    byId[id] = byId[id] || { orderId: id, date: r['作成日'], suppliers: {}, lines: [] };
    const s = r['発注先'];
    byId[id].suppliers[s] = (sup.find(x => x['発注先ID'] === s) || {})['発注先名'] || s;
    const m = items.find(x => x['品目ID'] === r['品目ID']) || {};
    byId[id].lines.push({ itemId: r['品目ID'], name: m['品目名'] || r['品目ID'],
                          unit: m['単位'] || '', qty: Number(r['数量']) || 0, supplier: s });
  });
  return Object.keys(byId).sort().reverse().map(k => {
    const o = byId[k];
    o.supplierNames = Object.keys(o.suppliers).map(x => o.suppliers[x]).join('・');
    return o;
  });
}

/** 納品書の品目マッピング：先方コード／伝票品名 から 内部品目ID を引く */
function mapSupplierItem(supplier, code, rawName) {
  const tbl = sheetData('商品コード対応');
  let hit = tbl.find(r => r['発注先'] === supplier && String(r['先方商品コード']) === String(code) && r['品目ID']);
  if (hit) return { itemId: String(hit['品目ID']), by: 'コード' };
  const norm = x => String(x || '').replace(/[\s　]/g, '');
  hit = tbl.find(r => r['発注先'] === supplier && norm(r['伝票上の品名']) === norm(rawName) && r['品目ID']);
  if (hit) return { itemId: String(hit['品目ID']), by: '品名' };
  return { itemId: null, by: null };
}

/** 品目×場所の現在庫（最新棚卸し＋それ以降の入出庫）を返す  {itemId: {locId: qty}} */
function stockByLocation() {
  const inv = latestInventory();
  const io = sheetData('入出庫');
  const out = {};
  Object.keys(inv).forEach(id => {
    out[id] = {};
    const byLoc = inv[id].byLoc || {};
    Object.keys(byLoc).forEach(loc => { out[id][loc] = byLoc[loc].qty; });
  });
  io.forEach(r => {
    const id = r['品目ID'], loc = r['場所ID'];
    if (!id || !loc) return;
    const base = (inv[id] && inv[id].byLoc && inv[id].byLoc[loc]) ? inv[id].byLoc[loc].at : new Date(0);
    if (new Date(r['日時']) <= base) return;
    out[id] = out[id] || {};
    out[id][loc] = (out[id][loc] || 0) + (r['種別'] === '納品' ? 1 : -1) * (Number(r['数量']) || 0);
  });
  return out;
}

/** 納品分を棚へ振り分ける指示を作る。
 *  定位置の本数（定数）は持たない方針なので、直近の「棚ごとの消費実績」の比率で割り振る。
 *  実績がまだ無い品目は、その品目を置いている棚に均等割り。端数は消費の多い棚へ寄せる。 */
function recentUsageByLocation(itemId) {
  // 棚卸しの連続する2時点の差（＋その間の納品）から、棚ごとの消費を出す
  const taken = sheetData('棚卸し').filter(r => r['品目ID'] === itemId);
  const io = sheetData('入出庫').filter(r => r['品目ID'] === itemId && r['種別'] === '納品');
  const byLoc = {};
  taken.forEach(r => {
    const loc = r['場所ID'] || '-';
    (byLoc[loc] = byLoc[loc] || []).push({ at: new Date(r['日時']), qty: Number(r['数量']) || 0 });
  });
  const use = {};
  Object.keys(byLoc).forEach(loc => {
    const a = byLoc[loc].sort((x, y) => x.at - y.at);
    let total = 0;
    for (let i = 0; i < a.length - 1; i++) {
      const inQty = io.filter(r => r['場所ID'] === loc &&
        new Date(r['日時']) > a[i].at && new Date(r['日時']) <= a[i + 1].at)
        .reduce((s, r) => s + (Number(r['数量']) || 0), 0);
      const d = a[i].qty + inQty - a[i + 1].qty;
      if (d > 0) total += d;
    }
    use[loc] = total;
  });
  return use;
}

function getPutaway(req) {
  const locs = sheetData('保管場所マスタ').filter(r => isOn(r['有効']));
  const items = sheetData('ドリンクマスタ');
  const stock = stockByLocation();
  const locName = id => { const l = locs.find(x => x['場所ID'] === id); return l ? l['場所名'] : id; };

  const lines = (req.rows || []).filter(r => r.itemId).map(r => {
    const m = items.find(x => x['品目ID'] === r.itemId) || {};
    const groups = String(m['棚卸し表'] || '').split(',').map(x => x.trim()).filter(Boolean);
    const cand = locs.filter(l => groups.indexOf(l['棚卸し表']) >= 0)
      .map(l => ({ locId: l['場所ID'], locName: l['場所名'],
                   stock: (stock[r.itemId] || {})[l['場所ID']] || 0, use: 0, put: 0 }));
    const use = recentUsageByLocation(r.itemId);
    cand.forEach(c => { c.use = use[c.locId] || 0; });

    const qty = Number(r.qty) || 0;
    const totalUse = cand.reduce((s, c) => s + c.use, 0);
    if (cand.length) {
      if (totalUse > 0) {
        cand.forEach(c => { c.put = Math.floor(qty * c.use / totalUse); });
      } else {
        cand.forEach(c => { c.put = Math.floor(qty / cand.length); });
      }
      let rest = qty - cand.reduce((s, c) => s + c.put, 0);
      cand.sort((a, b) => (b.use - a.use) || (a.stock - b.stock));
      for (let i = 0; rest > 0; i = (i + 1) % cand.length) { cand[i].put++; rest--; }
    }
    return {
      itemId: r.itemId, name: m['品目名'] || r.itemId, unit: m['単位'] || '',
      qty: qty, targets: cand.sort((a, b) => b.put - a.put),
      basis: totalUse > 0 ? '直近の棚別消費' : '均等割り',
      noPar: cand.length === 0,
    };
  });
  return { lines: lines };
}

function getStock() {
  const inv = latestInventory();
  const io = sheetData('入出庫');
  const items = sheetData('ドリンクマスタ').filter(r => isOn(r['有効']));
  return items.map(m => {
    const id = m['品目ID'];
    const base = inv[id] || { qty: 0, at: new Date(0) };
    const delta = io
      .filter(r => r['品目ID'] === id && new Date(r['日時']) > base.at)
      .reduce((s, r) => s + (r['種別'] === '納品' ? 1 : -1) * (Number(r['数量']) || 0), 0);
    return { itemId: id, name: m['品目名'], unit: m['単位'], stock: base.qty + delta, lastCount: base.at };
  });
}

function recordConsumption(now) {
  // 直前の棚卸し時点〜今回の間で: 消費 = 前棚卸し + 入庫 − 今棚卸し
  // v0.1では簡易版: シート「消費実績」へ期間集計を追記（詳細化はv0.2）
  // 将来: 施行予定と突き合わせて1婚礼ごとの実績に分解
}

function coefficients() {
  // 消費実績が貯まるまではマスタの係数を使う。
  // 実績が品目ごとに3期間以上あれば、実績から再計算した係数を優先。
  const hist = sheetData('消費実績');
  const items = sheetData('ドリンクマスタ').filter(r => isOn(r['有効']));
  const co = {};
  items.forEach(m => {
    const id = m['品目ID'];
    const h = hist.filter(r => r['品目ID'] === id && Number(r['期間内大人']) > 0);
    if (h.length >= 3) {
      const perAdult = h.reduce((s, r) => s + Number(r['消費量']) / Number(r['期間内大人']), 0) / h.length;
      co[id] = { adult: perAdult, child: Number(m['子ども係数']), source: '実績' };
    } else {
      co[id] = { adult: Number(m['大人係数']), child: Number(m['子ども係数']), source: 'マスタ' };
    }
  });
  return co;
}

/** 発注対象期間を決める。
 *  運用：発注は月曜。その週の土曜から翌金曜までを対象にする。
 *  weeks を 2 にすれば翌々週（年末年始など2週分まとめて発注する週）に伸ばせる。 */
function orderWindow(baseDate, weeks) {
  const d = new Date(baseDate); d.setHours(0, 0, 0, 0);
  const from = new Date(d);
  from.setDate(d.getDate() + ((6 - d.getDay()) % 7));   // 直近の土曜（当日が土ならその日）
  const to = new Date(from);
  to.setDate(from.getDate() + 7 * (weeks || 1) - 1);    // 対象最終日（金曜）
  return { from: from, to: to };
}

function getForecast(req) {
  const base = (req && req.base) ? new Date(req.base) : new Date();
  const win = orderWindow(base, (req && req.weeks) || 1);
  const yotei = sheetData('施行予定').filter(r => {
    const d = new Date(r['施行日']);
    return d >= win.from && d <= win.to && r['ステータス'] !== '中止';
  });
  const adults = yotei.reduce((s, r) => s + Number(r['大人人数'] || 0), 0);
  const children = yotei.reduce((s, r) => s + Number(r['子ども人数'] || 0), 0);

  const co = coefficients();
  const stock = getStock();
  const items = sheetData('ドリンクマスタ').filter(r => isOn(r['有効']));

  const lines = items.map(m => {
    const id = m['品目ID'];
    const need = adults * co[id].adult + children * co[id].child;
    const cur = (stock.find(s => s.itemId === id) || {}).stock || 0;
    const lot = Number(m['発注ロット']) || 1;
    const safety = Number(m['安全在庫']) || 0;
    const raw = Math.max(0, need + safety - cur);
    let order = Math.ceil(raw / lot) * lot;

    // 消費期限から決めた上限を超えないように丸める。
    // 上限在庫 = 1週あたり平均消費 × 許容在庫週数（高アルコールは3か月＝10週、ソフトは2週）
    const limitWeeks = Number(m['許容在庫週数']) || 2;
    const weekly = (co[id].adult * 55 + co[id].child * 4) || need || 1;  // 1週の目安消費
    const cap = Math.max(lot, Math.round(weekly * limitWeeks));
    // 削っても必ず満たす下限は「安全在庫を除いた今週の必要量」
    const minCover = Math.max(0, need - cur);
    let capped = false;
    while (order - lot >= 0 && cur + order - lot >= minCover && cur + order > cap) {
      order -= lot;
      capped = true;
    }
    if (order < 0) order = 0;

    return {
      itemId: id, name: m['品目名'], unit: m['単位'],
      need: Math.round(need * 10) / 10, stock: cur, safety: safety,
      order: order, coefSource: co[id].source,
      orderer: m['発注担当者'], supplier: m['発注先'],
      keep: m['保存区分'] || '', limitWeeks: limitWeeks,
      cap: cap, capped: capped,
      weeksOfStock: weekly ? Math.round((cur + order) / weekly * 10) / 10 : null,
    };
  });
  return {
    from: Utilities.formatDate(win.from, 'Asia/Tokyo', 'M月d日'),
    to:   Utilities.formatDate(win.to,   'Asia/Tokyo', 'M月d日'),
    weddings: yotei.length, adults: adults, children: children, lines: lines,
  };
}

function confirmOrder(req, emp) {
  const sh = SS().getSheetByName('発注');
  const stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMddHHmm');
  const lines = req.lines.filter(l => l.order > 0);
  const bySupplier = {};
  lines.forEach(l => {
    const sup = l.supplier || 'S00';
    (bySupplier[sup] = bySupplier[sup] || []).push(l);
  });
  const orders = Object.keys(bySupplier).map(sup => {
    const id = 'H' + stamp;               // 帳票は1セットなので発注IDは1本
    bySupplier[sup].forEach(l => {
      sh.appendRow([id, new Date(), sup, l.itemId, l.order, l.orderer || '', '発注済', emp.no]);
    });
    return { orderId: id, supplier: sup, lines: bySupplier[sup].length };
  });
  // 発注書PDF（在庫確認表＋ND堺3枚＋中野外食サプライ宛）を1本にまとめて出力
  let doc = null;
  try { doc = buildHacchusho('H' + stamp); } catch (e) { doc = { error: String(e.message || e) }; }
  // 発注書ができたらメールする。メールが失敗しても発注は成立させる。
  let mail = { sent: false, reason: '発注書が作れなかったため送っていません' };
  if (doc && !doc.error) {
    try { mail = mailHacchusho('H' + stamp, doc); }
    catch (e) { mail = { sent: false, reason: String(e.message || e) }; }
  }
  return { orders: orders, total: lines.length, doc: doc, mail: mail, orderId: 'H' + stamp };
}

// ============ 接続テスト ============
/** このAPIキーで使えるモデルを一覧する。GEMINI_MODEL に何を入れるか決めるときに実行する。 */
function listModels() {
  const key = PROP().getProperty('GEMINI_API_KEY');
  if (!key) { Logger.log('GEMINI_API_KEY が未設定です'); return; }
  const resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
    { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) { Logger.log('NG: %s', resp.getContentText().slice(0, 400)); return; }
  const list = (JSON.parse(resp.getContentText()).models || [])
    .filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0);
  Logger.log('generateContent が使えるモデル %s 件', list.length);
  list.forEach(m => Logger.log('  %s  （%s）', m.name.replace('models/', ''), m.displayName || ''));
}


/** 設定が正しいか順に確かめる。エディタでこの関数を選んで実行し、実行ログを見る。 */
function testSetup() {
  const p = PROP();
  const key = p.getProperty('GEMINI_API_KEY') || '';
  const model = p.getProperty('GEMINI_MODEL') || 'gemini-3.6-flash';
  const sid = p.getProperty('SPREADSHEET_ID') || '';

  Logger.log('--- スクリプト プロパティ ---');
  Logger.log('SPREADSHEET_ID : %s', sid ? sid.slice(0, 8) + '…（' + sid.length + '文字）' : '未設定');
  Logger.log('GEMINI_MODEL   : %s', model);
  Logger.log('GEMINI_API_KEY : %s', key ? key.slice(0, 4) + '…（' + key.length + '文字）' : '未設定');
  Logger.log('キー種別     : %s', key.indexOf('AQ.') === 0 ? '認証キー（2026年5月以降の新形式）'
             : key.indexOf('AIza') === 0 ? '標準キー（旧形式）' : '不明');

  Logger.log('--- スプレッドシート ---');
  try {
    const ss = SS();
    Logger.log('OK: %s', ss.getName());
    Logger.log('シート: %s', ss.getSheets().map(s => s.getName()).join(' / '));
  } catch (e) {
    Logger.log('NG: %s', e.message); return;
  }

  Logger.log('--- Gemini API ---');
  if (!key) { Logger.log('NG: APIキーが未設定'); return; }
  const resp = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify({ contents: [{ parts: [{ text: '「接続OK」とだけ返してください。' }] }] }) });
  const code = resp.getResponseCode();
  Logger.log('HTTP %s', code);
  if (code === 200) {
    const b = JSON.parse(resp.getContentText());
    Logger.log('OK: %s', b.candidates[0].content.parts[0].text.trim());
    Logger.log('=== すべて正常です。デプロイに進めます。 ===');
  } else {
    Logger.log('NG: %s', resp.getContentText().slice(0, 400));
  }
}
