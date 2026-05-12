/* =========================================================
   AI改善レポート β版 — script.js
   Claude API (Messages API) ストリーミング呼び出し
   ローカル実行・営業デモ用途
   ========================================================= */

/* ---------------------------------------------------------
   ⚠️ デモ用のローカル実行を前提とします。
   本番運用時は必ずバックエンド経由に変更し、
   フロントエンドにキーを置かないでください。
   ↓↓↓ ここにAPIキーを入れる ↓↓↓
   --------------------------------------------------------- */
const API_KEY = "YOUR_API_KEY";
/* --------------------------------------------------------- */

const API_ENDPOINT = "https://api.anthropic.com/v1/messages";
const API_VERSION  = "2023-06-01";
const MODEL        = "claude-sonnet-4-6";

// 文字数上限と必須項目
const FIELDS = [
  { key: "work",    label: "現在の業務内容",   max: 1000 },
  { key: "trouble", label: "困っていること",   max: 1000 },
  { key: "time",    label: "作業時間が多い業務", max: 1000 },
];

// 営業デモ用サンプル
const SAMPLE = {
  work:
    "月次決算、年末調整、確定申告の補助、顧問先(法人20社・個人15件)への月次報告書作成。" +
    "領収書の仕訳入力、給与計算、源泉徴収票の発行、税務相談対応も日常的に行っている。",
  trouble:
    "同じデータを会計ソフトと給与計算ソフト、Excelの管理表に転記しており重複作業が多い。" +
    "領収書の仕訳入力は紙の山と格闘しながらの作業で、月末に時間が逼迫しがち。" +
    "顧問先からの問い合わせはメール・電話・LINEが混在し、対応漏れの不安が常にある。",
  time:
    "領収書の仕訳入力に月40時間、月次報告書の作成に月25時間、" +
    "顧問先ごとのExcel管理表の更新に月15時間。年末調整シーズンは追加で60時間ほど発生する。",
};

// ----------------------------------------------------------
// DOMユーティリティ
// ----------------------------------------------------------
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// 文字数カウンター + バリデーション初期化
function setupFieldCounters() {
  FIELDS.forEach(({ key, max }) => {
    const ta      = $(`#input-${key}`);
    const counter = $(`#counter-${key}`);
    if (!ta || !counter) return;

    const numEl = counter.querySelector(".counter-num");

    const update = () => {
      const len = ta.value.length;
      numEl.textContent = String(len);
      counter.classList.toggle("is-near", len >= max * 0.9 && len < max);
      counter.classList.toggle("is-max",  len >= max);
      // 入力されたらエラー解除
      if (ta.value.trim()) clearFieldError(key);
    };

    ta.addEventListener("input", update);
    update();
  });
}

function setFieldError(key, message) {
  const wrap = document.querySelector(`.field[data-field="${key}"]`);
  const err  = $(`#error-${key}`);
  if (wrap) wrap.classList.add("field--error");
  if (err)  err.textContent = message;
}

function clearFieldError(key) {
  const wrap = document.querySelector(`.field[data-field="${key}"]`);
  const err  = $(`#error-${key}`);
  if (wrap) wrap.classList.remove("field--error");
  if (err)  err.textContent = "";
}

function clearAllFieldErrors() {
  FIELDS.forEach(({ key }) => clearFieldError(key));
}

// ----------------------------------------------------------
// エラーバナー
// ----------------------------------------------------------
function showError(message) {
  const banner  = $("#error-banner");
  const msgEl   = $("#error-banner-message");
  if (!banner || !msgEl) return;
  msgEl.textContent = message;
  banner.hidden = false;
  // スクロールを上に
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function hideError() {
  const banner = $("#error-banner");
  if (banner) banner.hidden = true;
}

// ----------------------------------------------------------
// トースト
// ----------------------------------------------------------
let toastTimer = null;
function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  // 次フレームで is-visible 付与
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
    setTimeout(() => { toast.hidden = true; }, 300);
  }, 1800);
}

// ----------------------------------------------------------
// サンプル入力 / クリア
// ----------------------------------------------------------
function fillSample() {
  FIELDS.forEach(({ key }) => {
    const ta = $(`#input-${key}`);
    if (ta) {
      ta.value = SAMPLE[key];
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  showToast("サンプル入力を読み込みました");
}

function clearAll() {
  FIELDS.forEach(({ key }) => {
    const ta = $(`#input-${key}`);
    if (ta) {
      ta.value = "";
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  clearAllFieldErrors();
  showToast("入力をクリアしました");
}

// ----------------------------------------------------------
// バリデーション
// ----------------------------------------------------------
function validateForm() {
  clearAllFieldErrors();
  let ok = true;
  let firstErrorKey = null;
  FIELDS.forEach(({ key, label }) => {
    const ta = $(`#input-${key}`);
    const v = (ta?.value || "").trim();
    if (!v) {
      setFieldError(key, `「${label}」を入力してください。`);
      if (!firstErrorKey) firstErrorKey = key;
      ok = false;
    }
  });
  if (!ok && firstErrorKey) {
    const target = $(`#input-${firstErrorKey}`);
    if (target) {
      target.focus();
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  return ok;
}

// ----------------------------------------------------------
// プロンプト生成
// ----------------------------------------------------------
const SYSTEM_PROMPT = `あなたは税理士事務所・中小企業向けの業務改善・AI活用コンサルタントです。
ユーザーから提示される「現在の業務内容」「困っていること」「作業時間が多い業務」をもとに、
具体的かつ実行可能な業務改善レポートを日本語で出力してください。

出力は必ず以下のJSONスキーマに厳密に従ってください。
- マークダウン記法(\`\`\` などのコードフェンス)や前後の説明文・あいさつを一切含めず、
  応答テキストは「有効なJSON文字列」のみとしてください。
- JSONの外側にコメントやテキストを付けてはいけません。
- 文字列内の改行は使わず、必要に応じて句点で区切ってください。

スキーマ:
{
  "current_issues": ["課題1", "課題2", "課題3"],
  "suggestions": [
    { "title": "提案タイトル", "detail": "具体的な内容" }
  ],
  "time_savings": "月あたり◯時間削減見込み(根拠の一文)",
  "priority": [
    { "rank": 1, "item": "最優先で取り組むべき施策", "reason": "理由" }
  ],
  "ai_methods": [
    { "tool": "推奨AIツール/活用方法", "use_case": "ユースケース" }
  ]
}

要件:
- current_issues は3〜5件、簡潔な体言止めで。
- suggestions は3〜5件、title は短く(15字程度)、detail は1〜2文で具体的に。
- time_savings は「月あたり◯時間削減見込み」を冒頭に置き、根拠の一文を続ける。
- priority は3件以上、rank は 1 から昇順で連番、item は短く、reason は具体的に。
- ai_methods は3〜5件、tool は具体名(例: ChatGPT, Claude, RPA, OCR, freee, マネーフォワード等)、use_case は税理士業務に即した内容。
- 税理士業界の専門用語(月次決算、年末調整、仕訳、源泉徴収、申告書 等)を適切に用いること。
- 個人情報の取り扱いやクラウド移行の留意点が関係する場合は detail/reason に簡潔に触れること。`;

function buildUserContent({ work, trouble, time }) {
  return [
    "以下の3項目について、上記スキーマに従ってJSONのみを返答してください。",
    "",
    "【現在の業務内容】",
    work,
    "",
    "【困っていること】",
    trouble,
    "",
    "【作業時間が多い業務】",
    time,
  ].join("\n");
}

// ----------------------------------------------------------
// Claude API (ストリーミング)
// ----------------------------------------------------------
async function callClaudeStream({ work, trouble, time }, onDelta) {
  const body = {
    model: MODEL,
    max_tokens: 2000,
    stream: true,
    system: SYSTEM_PROMPT,
    messages: [
      { role: "user", content: buildUserContent({ work, trouble, time }) },
    ],
  };

  let res;
  try {
    res = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        "anthropic-version": API_VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new ApiError("network", "通信エラーが発生しました");
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new ApiError(401, "APIキーが無効です。`script.js` の `API_KEY` を確認してください");
    }
    if (res.status === 429) {
      throw new ApiError(429, "リクエスト上限に達しました。しばらく待って再試行してください");
    }
    // それ以外
    let detail = "";
    try {
      const j = await res.json();
      detail = j?.error?.message ? `(${j.error.message})` : "";
    } catch (_) { /* noop */ }
    throw new ApiError(res.status, `APIエラーが発生しました${detail ? " " + detail : ""}`);
  }

  // Server-Sent Events を逐次パース
  const reader  = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullText = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE は "\n\n" 区切り
    let idx;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);

      // event: ... / data: ... の組
      const lines = chunk.split("\n");
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      if (dataLine === "[DONE]") continue;

      let evt;
      try {
        evt = JSON.parse(dataLine);
      } catch (_) {
        continue;
      }

      // text_delta を拾う
      if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
        const piece = evt.delta.text || "";
        fullText += piece;
        onDelta?.(piece, fullText);
      }
      // error イベントが届くケース
      if (evt.type === "error") {
        const msg = evt?.error?.message || "AIストリーミング中にエラーが発生しました";
        throw new ApiError("stream", msg);
      }
    }
  }

  return fullText;
}

class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ----------------------------------------------------------
// JSON 取り出し(LLMが余計な前置きを付けた場合のサルベージ)
// ----------------------------------------------------------
function extractJson(text) {
  if (!text) return null;
  let s = text.trim();
  // コードフェンス除去
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  // 最初の { と最後の } の間を抜き出す
  const first = s.indexOf("{");
  const last  = s.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;
  const slice = s.slice(first, last + 1);
  try {
    return JSON.parse(slice);
  } catch (_) {
    return null;
  }
}

// ----------------------------------------------------------
// 結果レンダリング
// ----------------------------------------------------------
function renderResult(data) {
  // 1) 現在の課題
  const issuesBody = $("#card-issues-body");
  issuesBody.innerHTML = "";
  (data.current_issues || []).forEach((t) => {
    const li = document.createElement("li");
    li.textContent = String(t);
    issuesBody.appendChild(li);
  });

  // 2) 改善提案
  const sugBody = $("#card-suggestions-body");
  sugBody.innerHTML = "";
  (data.suggestions || []).forEach((s) => {
    const wrap = document.createElement("div");
    wrap.className = "suggestions__item";
    const title = document.createElement("p");
    title.className = "suggestions__title";
    title.textContent = s.title || "";
    const detail = document.createElement("p");
    detail.className = "suggestions__detail";
    detail.textContent = s.detail || "";
    wrap.appendChild(title);
    wrap.appendChild(detail);
    sugBody.appendChild(wrap);
  });

  // 3) 削減できそうな工数
  const savingsText = String(data.time_savings || "");
  const main = $("#savings-main");
  const sub  = $("#savings-sub");
  // 「月あたり◯時間削減見込み(...)」のような形を主・補に分割
  const parenMatch = savingsText.match(/^(.+?)[(\(](.+)[)\)]\s*$/);
  if (parenMatch) {
    main.textContent = parenMatch[1].trim();
    sub.textContent  = parenMatch[2].trim();
  } else {
    // 句点で分割
    const parts = savingsText.split(/[。\n]/).filter(Boolean);
    if (parts.length >= 2) {
      main.textContent = parts[0].trim() + "。";
      sub.textContent  = parts.slice(1).join("。").trim();
    } else {
      main.textContent = savingsText;
      sub.textContent  = "";
    }
  }

  // 4) 優先順位
  const prioBody = $("#card-priority-body");
  prioBody.innerHTML = "";
  (data.priority || []).forEach((p, i) => {
    const li = document.createElement("li");
    const rank = document.createElement("span");
    rank.className = "priority__rank";
    rank.textContent = String(p.rank ?? i + 1);
    const body = document.createElement("div");
    body.className = "priority__body";
    const item = document.createElement("p");
    item.className = "priority__item";
    item.textContent = p.item || "";
    const reason = document.createElement("p");
    reason.className = "priority__reason";
    reason.textContent = p.reason || "";
    body.appendChild(item);
    body.appendChild(reason);
    li.appendChild(rank);
    li.appendChild(body);
    prioBody.appendChild(li);
  });

  // 5) AI活用方法
  const methodsBody = $("#card-methods-body");
  methodsBody.innerHTML = "";
  (data.ai_methods || []).forEach((m) => {
    const tag = document.createElement("div");
    tag.className = "method-tag";
    const tool = document.createElement("span");
    tool.className = "method-tag__tool";
    tool.textContent = m.tool || "";
    const useCase = document.createElement("span");
    useCase.className = "method-tag__case";
    useCase.textContent = m.use_case || "";
    tag.appendChild(tool);
    tag.appendChild(useCase);
    methodsBody.appendChild(tag);
  });

  // カードをfade-in (150msずらし)
  const order = ["issues", "suggestions", "savings", "priority", "methods"];
  order.forEach((id, i) => {
    const card = document.querySelector(`.card[data-card="${id}"]`);
    if (!card) return;
    card.hidden = false;
    setTimeout(() => card.classList.add("is-visible"), 60 + i * 150);
  });
}

// ----------------------------------------------------------
// コピー機能
// ----------------------------------------------------------
function setupCopyButtons() {
  $$(".card__copy").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.copy;
      const text = collectCardText(key);
      if (!text) {
        showToast("コピーできる内容がありません");
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        const original = btn.textContent;
        btn.textContent = "コピー済み";
        btn.classList.add("is-copied");
        showToast("クリップボードにコピーしました");
        setTimeout(() => {
          btn.textContent = original;
          btn.classList.remove("is-copied");
        }, 1500);
      } catch (_) {
        // フォールバック
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          showToast("クリップボードにコピーしました");
        } catch (__) {
          showToast("コピーに失敗しました");
        }
      }
    });
  });
}

function collectCardText(key) {
  switch (key) {
    case "issues": {
      const items = $$("#card-issues-body li").map((li) => "・" + li.textContent.trim());
      return items.length ? `【現在の課題】\n${items.join("\n")}` : "";
    }
    case "suggestions": {
      const parts = $$("#card-suggestions-body .suggestions__item").map((el) => {
        const t = el.querySelector(".suggestions__title")?.textContent.trim() || "";
        const d = el.querySelector(".suggestions__detail")?.textContent.trim() || "";
        return `■ ${t}\n  ${d}`;
      });
      return parts.length ? `【AIによる改善提案】\n${parts.join("\n")}` : "";
    }
    case "savings": {
      const m = $("#savings-main")?.textContent.trim() || "";
      const s = $("#savings-sub")?.textContent.trim() || "";
      const body = [m, s].filter(Boolean).join(" / ");
      return body ? `【削減できそうな工数】\n${body}` : "";
    }
    case "priority": {
      const parts = $$("#card-priority-body li").map((li) => {
        const r = li.querySelector(".priority__rank")?.textContent.trim() || "";
        const i = li.querySelector(".priority__item")?.textContent.trim() || "";
        const re = li.querySelector(".priority__reason")?.textContent.trim() || "";
        return `${r}位. ${i}\n    理由: ${re}`;
      });
      return parts.length ? `【導入優先順位】\n${parts.join("\n")}` : "";
    }
    case "methods": {
      const parts = $$("#card-methods-body .method-tag").map((el) => {
        const t = el.querySelector(".method-tag__tool")?.textContent.trim() || "";
        const u = el.querySelector(".method-tag__case")?.textContent.trim() || "";
        return `・${t}: ${u}`;
      });
      return parts.length ? `【推奨AI活用方法】\n${parts.join("\n")}` : "";
    }
    default:
      return "";
  }
}

// ----------------------------------------------------------
// 分析フロー本体
// ----------------------------------------------------------
function getFormValues() {
  return {
    work:    ($("#input-work")?.value    || "").trim(),
    trouble: ($("#input-trouble")?.value || "").trim(),
    time:    ($("#input-time")?.value    || "").trim(),
  };
}

function resetResultUI() {
  // カードを隠す
  $$(".card[data-card]").forEach((c) => {
    c.hidden = true;
    c.classList.remove("is-visible");
  });
  // 内容クリア
  ["card-issues-body", "card-suggestions-body", "card-priority-body", "card-methods-body"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  });
  const m = $("#savings-main"); if (m) m.textContent = "—";
  const s = $("#savings-sub");  if (s) s.textContent = "";
  const sp = $("#stream-preview-body"); if (sp) sp.textContent = "";
}

function setLoading(loading) {
  const btn = $("#submit-btn");
  if (!btn) return;
  btn.disabled = loading;
  btn.classList.toggle("is-loading", loading);
  const txt = btn.querySelector(".btn-primary__text");
  if (txt) txt.textContent = loading ? "AIが分析中…" : "AI分析開始";
}

async function handleSubmit(e) {
  e.preventDefault();
  hideError();
  if (!validateForm()) return;

  // APIキー未設定チェック(任意の親切エラー)
  if (!API_KEY || API_KEY === "YOUR_API_KEY") {
    showError("APIキーが設定されていません。`script.js` 冒頭の `API_KEY` を設定してください。");
    return;
  }

  const values = getFormValues();
  setLoading(true);
  resetResultUI();

  // セクションを表示しスケルトンを出す
  const results = $("#results");
  const skeleton = $("#skeleton-grid");
  const grid = $("#result-grid");
  const preview = $("#stream-preview");
  const previewBody = $("#stream-preview-body");
  const statusText = $("#results-status-text");

  results.hidden = false;
  results.classList.remove("is-done");
  skeleton.hidden = false;
  grid.hidden = true;
  preview.hidden = false;
  if (statusText) statusText.textContent = "Claude AI が応答しています…";

  // スムーズスクロール
  results.scrollIntoView({ behavior: "smooth", block: "start" });

  let fullText = "";
  try {
    fullText = await callClaudeStream(values, (piece, total) => {
      // タイピング風表示 (末尾のみ追加)
      previewBody.textContent = total;
      // 自動スクロール
      const pre = $(".stream-preview");
      if (pre) pre.scrollTop = pre.scrollHeight;
    });
  } catch (err) {
    setLoading(false);
    if (err instanceof ApiError) {
      showError(err.message);
    } else {
      showError("通信エラーが発生しました");
    }
    skeleton.hidden = true;
    preview.hidden = true;
    if (statusText) statusText.textContent = "エラーが発生しました";
    return;
  }

  // JSONパース
  const data = extractJson(fullText);
  if (!data) {
    setLoading(false);
    showError("AIの応答形式が不正です。再試行してください");
    skeleton.hidden = true;
    preview.hidden = true;
    if (statusText) statusText.textContent = "AIの応答形式が不正でした";
    return;
  }

  // 表示切り替え
  skeleton.hidden = true;
  grid.hidden = false;
  // プレビューはそのまま残してもよいが、結果が整ったので畳む
  setTimeout(() => { preview.hidden = true; }, 600);

  renderResult(data);

  setLoading(false);
  results.classList.add("is-done");
  if (statusText) statusText.textContent = "分析が完了しました";
}

// ----------------------------------------------------------
// 初期化
// ----------------------------------------------------------
function init() {
  setupFieldCounters();
  setupCopyButtons();

  $("#analysis-form")?.addEventListener("submit", handleSubmit);
  $("#sample-btn")?.addEventListener("click", fillSample);
  $("#clear-btn")?.addEventListener("click", clearAll);
  $("#error-banner-close")?.addEventListener("click", hideError);

  // 営業デモ用: ページ読み込み時にサンプル入力をプリセット
  // ユーザーが手で入れたい場合は「クリア」ボタンですぐ消せる
  fillSampleSilent();
}

function fillSampleSilent() {
  FIELDS.forEach(({ key }) => {
    const ta = $(`#input-${key}`);
    if (ta && !ta.value) {
      ta.value = SAMPLE[key];
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
