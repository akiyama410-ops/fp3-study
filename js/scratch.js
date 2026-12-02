// 問題を解く画面で使う「メモ・電卓」（計算用紙の代わり）
// メモは自分で消すまでこの端末に残します。

const MEMO_KEY = "fp3-scratch";
const TAB_KEY = "fp3-scratch-tab";

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch (_) {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (_) {}
}

// ===== 電卓の計算（eval は使わず、＋−×÷ と % とかっこだけを自分で計算する） =====
const OPS = { "+": 1, "−": 1, "×": 2, "÷": 2 };

function tokenize(expr) {
  const out = [];
  let num = "";
  const pushNum = () => {
    if (num) {
      if (num === "." || (num.match(/\./g) || []).length > 1) throw new Error("bad");
      out.push(Number(num));
      num = "";
    }
  };
  for (const ch of expr) {
    if (/[0-9.]/.test(ch)) num += ch;
    else {
      pushNum();
      if (ch in OPS || ch === "%" || ch === "(" || ch === ")") out.push(ch);
    }
  }
  pushNum();
  return out;
}

// 数字の前のマイナス（「−5」「×−2」）は、0 から引く形にして計算する
export function calculate(expr) {
  const tokens = tokenize(expr);
  let i = 0;
  const peek = () => tokens[i];
  const factor = () => {
    let t = tokens[i++];
    if (t === "−") return -factor();
    if (t === "+") return factor();
    let v;
    if (t === "(") {
      v = sum();
      if (tokens[i] === ")") i += 1;
    } else if (typeof t === "number") v = t;
    else throw new Error("bad");
    while (peek() === "%") {
      i += 1;
      v /= 100;
    }
    return v;
  };
  const term = () => {
    let v = factor();
    while (peek() === "×" || peek() === "÷") {
      const op = tokens[i++];
      const r = factor();
      if (op === "÷" && r === 0) throw new Error("zero");
      v = op === "×" ? v * r : v / r;
    }
    return v;
  };
  const sum = () => {
    let v = term();
    while (peek() === "+" || peek() === "−") {
      const op = tokens[i++];
      // 「1000 + 5%」は電卓と同じく「1000 の 5%」を足す
      const start = i;
      let r = term();
      if (tokens[i - 1] === "%" && i - start === 2) r = v * r;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  if (!tokens.length) return null;
  const v = sum();
  if (i !== tokens.length || !isFinite(v)) throw new Error("bad");
  return Math.round(v * 1e10) / 1e10;
}

export function formatNum(v) {
  if (v == null) return "";
  return v.toLocaleString("ja-JP", { maximumFractionDigits: 10 });
}

// ===== 画面 =====
let root = null;
let open = false;
let expr = "";
let lastResult = null;
let lastExpr = ""; // 「＝」を押したときの式（メモに書くときに使う）

const KEYS = [
  ["C", "(", ")", "÷"],
  ["7", "8", "9", "×"],
  ["4", "5", "6", "−"],
  ["1", "2", "3", "+"],
  ["0", ".", "%", "⌫"],
];

function build() {
  root = document.createElement("div");
  root.className = "scratch";
  root.innerHTML = `
    <button class="scratch-fab" id="sc-fab" aria-expanded="false" aria-controls="sc-panel">🧮 電卓・メモ</button>
    <section class="scratch-panel" id="sc-panel" hidden aria-label="電卓・メモ">
      <div class="sc-head">
        <div class="sc-tabs" role="tablist">
          <button role="tab" data-tab="calc">🧮 電卓</button>
          <button role="tab" data-tab="memo">📝 メモ</button>
        </div>
        <button class="sc-close" id="sc-close" aria-label="閉じる">✕</button>
      </div>
      <div class="sc-body" data-body="calc">
        <div class="sc-display" aria-live="polite"><div class="sc-expr" id="sc-expr"></div><div class="sc-result" id="sc-result">0</div></div>
        <div class="sc-keys">${KEYS.flat().map((k) => `<button data-key="${k}" class="${k in OPS || k === "÷" ? "op" : k === "C" || k === "⌫" ? "fn" : ""}">${k}</button>`).join("")}<button data-key="=" class="eq">＝</button></div>
        <button class="btn small sc-to-memo" id="sc-to-memo">答えをメモに書く</button>
      </div>
      <div class="sc-body" data-body="memo" hidden>
        <textarea id="sc-memo" rows="5" placeholder="計算の途中や、気づいたことを書けます（自分で消すまで残ります）"></textarea>
        <div class="toolbar"><button class="btn small" id="sc-clear">全部消す</button></div>
      </div>
    </section>`;
  document.body.appendChild(root);

  const panel = root.querySelector("#sc-panel");
  const fab = root.querySelector("#sc-fab");
  const memo = root.querySelector("#sc-memo");
  memo.value = read(MEMO_KEY, "");
  memo.addEventListener("input", () => write(MEMO_KEY, memo.value));

  const setOpen = (v) => {
    open = v;
    panel.hidden = !v;
    fab.hidden = v;
    fab.setAttribute("aria-expanded", String(v));
    document.body.classList.toggle("scratch-open", v);
  };
  fab.addEventListener("click", () => setOpen(true));
  root.querySelector("#sc-close").addEventListener("click", () => setOpen(false));

  const showTab = (tab) => {
    write(TAB_KEY, tab);
    root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    root.querySelectorAll("[data-body]").forEach((b) => (b.hidden = b.dataset.body !== tab));
  };
  root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  showTab(read(TAB_KEY, "calc") === "memo" ? "memo" : "calc");

  const exprEl = root.querySelector("#sc-expr");
  const resEl = root.querySelector("#sc-result");
  const draw = (final) => {
    exprEl.textContent = expr;
    let v = null;
    try {
      v = calculate(expr);
    } catch (e) {
      if (final) {
        resEl.textContent = e.message === "zero" ? "0では割れません" : "式が正しくありません";
        return;
      }
    }
    resEl.textContent = v == null ? (final || !expr ? "0" : resEl.textContent) : formatNum(v);
    if (final && v != null) lastResult = v;
  };
  const press = (k) => {
    if (k === "C") {
      expr = "";
      lastResult = null;
      lastExpr = "";
    } else if (k === "⌫") expr = expr.slice(0, -1);
    else if (k === "=") {
      draw(true);
      if (lastResult != null && /[+−×÷%(]/.test(expr)) {
        lastExpr = expr;
        expr = String(lastResult).replace("-", "−");
      }
      return;
    } else {
      // 答えのすぐあとに数字を押したら、新しい計算を始める
      if (lastResult != null && expr === String(lastResult).replace("-", "−") && /[0-9.]/.test(k)) expr = "";
      lastResult = null;
      lastExpr = "";
      // 演算子を続けて押したら、あとのものに置きかえる（マイナスだけは「×−」のように続けてよい）
      if (k in OPS && /[+−×÷]$/.test(expr) && !(k === "−" && /[×÷]$/.test(expr))) expr = expr.slice(0, -1);
      if (expr.length < 60) expr += k;
    }
    draw(false);
  };
  root.querySelector(".sc-keys").addEventListener("click", (e) => {
    const b = e.target.closest("[data-key]");
    if (b) press(b.dataset.key);
  });
  // パソコンのキーボードでも打てるように（メモ欄に入力中は除く）
  document.addEventListener("keydown", (e) => {
    if (!open || root.querySelector('[data-body="calc"]').hidden) return;
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
    const map = { "*": "×", "/": "÷", "-": "−", "+": "+", Enter: "=", "=": "=", Backspace: "⌫", Escape: "C", Delete: "C" };
    const k = map[e.key] || (/^[0-9.%()]$/.test(e.key) ? e.key : null);
    if (k) {
      e.preventDefault();
      press(k);
    }
  });
  root.querySelector("#sc-to-memo").addEventListener("click", () => {
    let v = null;
    try {
      v = calculate(expr);
    } catch (_) {}
    if (v == null) return;
    const shown = lastExpr || expr;
    const line = /[+−×÷%(]/.test(shown) ? `${shown} = ${formatNum(v)}` : formatNum(v);
    memo.value = memo.value ? `${memo.value.replace(/\s+$/, "")}\n${line}` : line;
    write(MEMO_KEY, memo.value);
    showTab("memo");
  });
  root.querySelector("#sc-clear").addEventListener("click", () => {
    if (!memo.value || !confirm("メモを全部消しますか？")) return;
    memo.value = "";
    write(MEMO_KEY, "");
  });
  root.setOpen = setOpen;
}

// 問題を解く画面のときだけ出す
export function showScratch(show) {
  if (!root) {
    if (!show) return;
    build();
  }
  root.hidden = !show;
  if (!show && open) root.setOpen(false);
}
