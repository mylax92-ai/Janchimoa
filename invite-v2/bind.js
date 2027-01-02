/* 잔치모아 v2 초대장 — 템플릿 ↔ 앱 데이터 연결
   - 앱(부모 창)이 iframe 주소 해시(#d=...)로 글자 데이터를, postMessage로 사진을 넘긴다.
   - 해시·메시지가 없으면 템플릿에 들어 있는 샘플 그대로 보여 준다.
   - 사진: photos[0] = 대표 사진, photos[1..8] = 사진첩(갤러리) 사진.
     · 갤러리 사진이 없으면 사진첩 섹션을 숨긴다(빈 영역 방지).
     · 미리보기 샘플 상태(공유 링크가 아님)에서는 템플릿이 window.__V2_GALLERY_SLOTS 로
       넘긴 칸 수만큼 플레이스홀더 카드(🤍 + '사진넣기', 번호 없음)로 사진첩을 채운다.
       (문구 window.__V2_GALLERY_CAPTION 기본 '사진넣기', 아이콘 window.__V2_GALLERY_ICONS 기본 ['🤍'])
       플레이스홀더는 누를 수 없고 라이트박스도 열지 않는다.
       공유 링크(shared)인데 사진이 없으면 숨긴다.
   - 개인정보는 이 파일을 거치지 않고 DOM에만 반영된다(저장·전송 없음). */
(function () {
  'use strict';
  var seed = window.__INV_SEED || null;
  var real = false;
  var shared = !!(seed && seed.shared);
  var photos = [];          /* 부모가 넘긴 사진 목록: [0]=대표, [1..]=갤러리 */
  var gallery = [];         /* 지금 사진첩에 그려진 실제 사진 주소 목록(플레이스홀더 제외) */
  var galleryPh = 0;        /* 지금 사진첩에 그려진 플레이스홀더 카드 수 */
  var lbIndex = 0;
  var embedded = false;
  try { embedded = !!(window.parent && window.parent !== window); } catch (e) { embedded = true; }
  var standalone = !seed && !embedded;   /* 템플릿 파일을 그대로 연 샘플 상태 */

  /* ── 구성 박스(켜기/끄기) · 마음 전하실 곳(계좌) ── */
  var SEC_DEFAULT = { letter: true, cal: true, gallery: true, place: true, account: false, wish: true };
  function normalizeSections(s) {
    var out = {};
    for (var k in SEC_DEFAULT) out[k] = SEC_DEFAULT[k];
    if (s && typeof s === 'object') {
      for (var k2 in SEC_DEFAULT) if (typeof s[k2] === 'boolean') out[k2] = s[k2];
    }
    return out;
  }
  function cleanAccounts(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 2).map(function (a) {
      a = a || {};
      return {
        label: String(a.label != null ? a.label : (a.who || '')).slice(0, 24),
        bank: String(a.bank || '').slice(0, 20),
        num: String(a.num != null ? a.num : (a.account || '')).slice(0, 30),
        holder: String(a.holder || '').slice(0, 16)
      };
    }).filter(function (a) { return (a.bank || '').trim() || (a.num || '').trim(); });
  }
  var sections = normalizeSections(seed && seed.sections);
  var accounts = cleanAccounts(seed && seed.accounts);

  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ── 글자 ── */
  function applyText(t) {
    if (!t) return;
    $$('[data-bind]').forEach(function (el) {
      var k = el.getAttribute('data-bind');
      if (!(k in t)) return;
      var v = t[k];
      if (v === '' || v == null) { el.hidden = true; return; }
      el.hidden = false;
      el.textContent = v;
    });
    $$('[data-html]').forEach(function (el) {
      var k = el.getAttribute('data-html');
      if (!(k in t)) return;
      var v = t[k];
      if (v === '' || v == null) { el.hidden = true; return; }
      el.hidden = false;
      el.innerHTML = v;
    });
    $$('[data-bind-ph]').forEach(function (el) {
      var k = el.getAttribute('data-bind-ph');
      if (!(k in t)) return;
      var v = t[k];
      if (v === '' || v == null) return;
      el.setAttribute('placeholder', v);
    });
    /* aria-label 같은 접근성 이름도 글자 데이터로 맞춰 쓴다 (예: 템플릿 샘플 이름이 낭독되는 것 방지) */
    $$('[data-bind-aria]').forEach(function (el) {
      var k = el.getAttribute('data-bind-aria');
      if (!(k in t)) return;
      var v = t[k];
      if (v === '' || v == null) return;
      el.setAttribute('aria-label', v);
    });
  }

  /* ── 실데이터 여부에 따라 샘플 구역/실제 구역 전환 ── */
  function applyReal(on) {
    real = !!on;
    document.documentElement.setAttribute('data-real', real ? '1' : '0');
    $$('[data-sample-only]').forEach(function (el) { el.hidden = real; });
    $$('[data-real-only]').forEach(function (el) { el.hidden = !real; });
  }

  /* ── 지도 링크 · 주소 복사 ── */
  function applyLinks(l) {
    if (!l) return;
    $$('[data-v2="naver"]').forEach(function (a) { if (l.naver) a.href = l.naver; });
    $$('[data-v2="kakao"]').forEach(function (a) { if (l.kakao) a.href = l.kakao; });
    $$('[data-copy-addr]').forEach(function (btn) {
      if (!l.addr) { btn.hidden = true; return; }
      btn.hidden = false;
      btn.setAttribute('data-copy', l.addr);
    });
  }

  /* ── 사진 ── */
  function applyPhotos(list) {
    photos = Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string' && x; }) : [];
    if (photos.length) {
      $$('[data-photo]').forEach(function (el) {
        var i = parseInt(el.getAttribute('data-photo'), 10) || 0;
        var src = photos[i] || photos[0];
        if (!src) return;
        if (el.tagName === 'IMG') {
          el.src = src;
          el.removeAttribute('srcset');
        } else {
          var img = el.querySelector('img');
          if (img) { img.src = src; img.removeAttribute('srcset'); }
          else el.style.backgroundImage = 'url("' + src + '")';
          if (el.hidden) el.hidden = false;
        }
      });
    }
    renderGallery();
  }

  /* ── 사진첩(갤러리) ── */
  /* 항목은 실제 사진 주소(문자열) 또는 { ph: true }(샘플용 플레이스홀더 카드) */
  function galleryItems() {
    if (photos.length) return photos.length >= 2 ? photos.slice(1, 9) : [];
    if (shared) return [];
    var n = parseInt(window.__V2_GALLERY_SLOTS, 10) || 0;
    n = Math.max(0, Math.min(n, 8));
    var out = [];
    for (var i = 0; i < n; i++) out.push({ ph: true });
    return out;
  }
  function phEmoji() {
    var ic = window.__V2_GALLERY_ICONS;
    if (Array.isArray(ic)) ic = ic.filter(function (x) { return x; });
    else ic = [];
    return String(ic.length ? ic[0] : '🤍');
  }
  function phCaption() { return window.__V2_GALLERY_CAPTION || '사진넣기'; }
  function renderGallery() {
    var items = galleryItems();
    gallery = items.filter(function (x) { return typeof x === 'string'; });
    galleryPh = items.length - gallery.length;
    var galleryOn = standalone || sections.gallery !== false;
    $$('[data-v2-gallery]').forEach(function (sec) {
      var list = sec.querySelector('[data-v2-gallery-list]');
      if (!list) return;
      if (!items.length || !galleryOn) {
        sec.hidden = true;
        list.innerHTML = '';
        list.removeAttribute('data-n');
        list.removeAttribute('data-ph');
        return;
      }
      var mode = list.getAttribute('data-v2-gallery-list') || 'grid';
      var solo = false;
      if (mode === 'wide-grid') solo = items.length >= 2 && items.length % 2 === 0;
      else if (mode === 'grid') solo = items.length % 2 === 1;
      list.innerHTML = items.map(function (it, i) {
        var cls = 'v2g-item' + (solo && i === items.length - 1 ? ' v2g-last-solo' : '');
        var num = (i + 1 < 10 ? '0' : '') + (i + 1);
        if (typeof it === 'string') {
          return '<figure class="' + cls + '" data-v2-lb="' + i + '" role="button" tabindex="0" aria-label="사진 ' + (i + 1) + ' 크게 보기">' +
            '<img src="' + esc(it) + '" alt="사진 ' + (i + 1) + '" loading="lazy" draggable="false">' +
            '<figcaption class="v2g-cap" aria-hidden="true">' + num + '</figcaption></figure>';
        }
        /* 플레이스홀더: 버튼 아님(data-v2-lb 없음) → 눌러도 라이트박스가 열리지 않는다 */
        return '<figure class="' + cls + ' v2g-ph" data-v2-ph="' + i + '" aria-label="' + esc(phCaption()) + '">' +
          '<div class="v2g-ph-box" aria-hidden="true">' +
            '<span class="v2g-ph-ico">' + phEmoji() + '</span>' +
            '<span class="v2g-ph-label">' + esc(phCaption()) + '</span>' +
          '</div></figure>';
      }).join('');
      list.setAttribute('data-n', String(items.length));
      if (galleryPh) list.setAttribute('data-ph', String(galleryPh));
      else list.removeAttribute('data-ph');
      sec.hidden = false;
    });
  }

  /* ── 사진 크게 보기(라이트박스) — 모든 템플릿 공용 ── */
  function injectStyle() {
    if (document.getElementById('v2g-style')) return;
    var st = document.createElement('style');
    st.id = 'v2g-style';
    st.textContent = [
      'html.v2g-open,html.v2g-open body{overflow:hidden!important}',
      '[data-v2-gallery][hidden]{display:none!important}',
      '.v2g-item{cursor:zoom-in;-webkit-tap-highlight-color:transparent}',
      '.v2g-item.v2g-ph{cursor:default!important}',
      '.v2g-lb{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(14,12,10,.95);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:0;margin:0;width:100vw;height:100vh}',
      '.v2g-lb[hidden]{display:none!important}',
      '.v2g-lb-img{display:block;max-width:100vw;max-height:100vh;width:auto;height:auto;object-fit:contain;margin:0;border:0;border-radius:0;background:transparent;box-shadow:none;user-select:none;-webkit-user-drag:none}',
      '.v2g-lb-top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:calc(14px + env(safe-area-inset-top)) 16px 14px;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,0));color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:12px;font-weight:600;letter-spacing:.08em}',
      '.v2g-lb-x{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:16px;line-height:1;cursor:pointer}',
      '.v2g-lb-x:active,.v2g-lb-nav:active{opacity:.7}',
      '.v2g-lb-nav{position:absolute;top:50%;z-index:2;display:flex;align-items:center;justify-content:center;width:42px;height:42px;margin-top:-21px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:24px;line-height:1;cursor:pointer}',
      '.v2g-lb-nav.prev{left:10px}',
      '.v2g-lb-nav.next{right:10px}',
      '.v2g-lb-nav[disabled]{opacity:.22;cursor:default}',
      /* 구성 박스 · 마음 전하실 곳(계좌) */
      '[data-v2-sec][hidden]{display:none!important}',
      '[data-v2-accounts][hidden]{display:none!important}',
      '.v2-accounts{display:flex;flex-direction:column;gap:8px;margin-top:10px}',
      '.v2-acc-item{padding:12px 13px;border-radius:12px;border:1px solid var(--line,rgba(0,0,0,.12));background:rgba(255,255,255,.6);text-align:left}',
      '.v2-acc-label{margin:0 0 5px;font-size:12px;font-weight:700;color:var(--ink)}',
      '.v2-acc-bank{margin:0;font-size:11px;color:var(--muted,#8a8478);letter-spacing:.02em}',
      '.v2-acc-num{margin:3px 0 0;font-size:15px;font-weight:700;color:var(--ink);letter-spacing:.02em;font-variant-numeric:tabular-nums;word-break:break-all}',
      '.v2-acc-holder{margin:3px 0 0;font-size:11px;color:var(--muted,#8a8478)}',
      '.v2-acc-copy{display:inline-flex;align-items:center;justify-content:center;width:100%;height:38px;margin-top:10px;border-radius:999px;border:1px solid var(--line-strong,var(--line,rgba(0,0,0,.2)));background:transparent;color:var(--ink);font:inherit;font-size:12px;font-weight:700;cursor:pointer}',
      '.v2-acc-copy:active{opacity:.7}',
      '.v2-acc-copy.is-copied{background:var(--ink);color:var(--paper,#fff);border-color:var(--ink)}',
      /* 초대장 하단 '답례품 인기 BEST' 배너 (쿠팡 파트너스 고지) */
      '.v2-giftbn{max-width:360px;margin:18px auto 78px;padding:0 2px;text-align:left;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;line-height:1.5}',
      '.v2-giftbn-go{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:10px 12px;border-radius:12px;border:1px solid rgba(120,110,95,.18);background:rgba(255,255,255,.72);text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.v2-giftbn-go:active{opacity:.75}',
      '.v2-giftbn-em{flex:none;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;background:rgba(120,110,95,.08);font-size:17px;line-height:1}',
      '.v2-giftbn-tx{flex:1;min-width:0}',
      '.v2-giftbn-tx b{display:block;font-size:12.5px;font-weight:700;letter-spacing:-.02em;color:#2B2925;line-height:1.3}',
      '.v2-giftbn-tx em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;color:#7B7468;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.v2-giftbn-ar{flex:none;color:#7B7468;font-size:16px;line-height:1}',
      '.v2-giftbn-note{margin:5px 2px 0;font-size:10.5px;line-height:1.45;color:#6E6A60;letter-spacing:-.01em;word-break:keep-all}',
      '#v2gToast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom));z-index:2147483600;transform:translate(-50%,10px);max-width:calc(100vw - 40px);padding:10px 16px;border-radius:999px;background:rgba(24,22,20,.88);color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:12px;font-weight:600;letter-spacing:-.01em;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;text-align:center}',
      '#v2gToast.on{opacity:1;transform:translate(-50%,0)}'
    ].join('');
    document.head.appendChild(st);
  }
  function ensureLb() {
    if (document.getElementById('v2gLb')) return;
    var lb = document.createElement('div');
    lb.className = 'v2g-lb';
    lb.id = 'v2gLb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', '사진 크게 보기');
    lb.setAttribute('hidden', '');
    lb.setAttribute('aria-hidden', 'true');
    lb.innerHTML = '<div class="v2g-lb-top"><span class="v2g-lb-count">1 / 1</span>' +
      '<button type="button" class="v2g-lb-x" aria-label="닫기">✕</button></div>' +
      '<img class="v2g-lb-img" src="" alt="">' +
      '<button type="button" class="v2g-lb-nav prev" aria-label="이전 사진">‹</button>' +
      '<button type="button" class="v2g-lb-nav next" aria-label="다음 사진">›</button>';
    document.body.appendChild(lb);
  }
  function lbOpen(i) {
    if (!gallery.length) return;
    injectStyle(); ensureLb();
    var n = parseInt(i, 10);
    if (isNaN(n)) n = 0;
    lbIndex = Math.max(0, Math.min(n, gallery.length - 1));
    var lb = document.getElementById('v2gLb');
    lb.querySelector('.v2g-lb-img').src = gallery[lbIndex];
    lb.querySelector('.v2g-lb-count').textContent = (lbIndex + 1) + ' / ' + gallery.length;
    lb.querySelector('.v2g-lb-nav.prev').disabled = lbIndex === 0;
    lb.querySelector('.v2g-lb-nav.next').disabled = lbIndex === gallery.length - 1;
    lb.hidden = false;
    lb.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('v2g-open');
  }
  function lbClose() {
    var lb = document.getElementById('v2gLb');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lb.setAttribute('aria-hidden', 'true');
    lb.querySelector('.v2g-lb-img').removeAttribute('src');
    document.documentElement.classList.remove('v2g-open');
  }
  function lbStep(dir) {
    var n = lbIndex + dir;
    if (n < 0 || n >= gallery.length) return;
    lbOpen(n);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var lb = document.getElementById('v2gLb');
    if (lb && !lb.hidden) {
      if (t === lb) { lbClose(); return; }
      if (t.closest('.v2g-lb-x')) { lbClose(); return; }
      if (t.closest('.v2g-lb-nav.prev')) { lbStep(-1); return; }
      if (t.closest('.v2g-lb-nav.next')) { lbStep(1); return; }
      return;
    }
    var it = t.closest('[data-v2-lb]');
    if (it) lbOpen(it.getAttribute('data-v2-lb'));
  });
  document.addEventListener('keydown', function (e) {
    var lb = document.getElementById('v2gLb');
    if (!lb || lb.hidden) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('[data-v2-lb]')) {
        e.preventDefault();
        lbOpen(e.target.closest('[data-v2-lb]').getAttribute('data-v2-lb'));
      }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); lbClose(); }
    else if (e.key === 'ArrowLeft') lbStep(-1);
    else if (e.key === 'ArrowRight') lbStep(1);
  });
  var tx = null, ty = null;
  document.addEventListener('touchstart', function (e) {
    var lb = document.getElementById('v2gLb');
    if (!lb || lb.hidden || !e.touches || !e.touches[0]) return;
    tx = e.touches[0].clientX; ty = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (tx == null) return;
    var t = e.changedTouches && e.changedTouches[0];
    if (t) {
      var dx = t.clientX - tx, dy = t.clientY - ty;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) lbStep(dx < 0 ? 1 : -1);
    }
    tx = ty = null;
  }, { passive: true });

  /* ── 주소 복사(템플릿 자체 스크립트와 별개로 동작하도록 위임 처리) ── */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-copy-addr],[data-v2="copyaddr"]');
    if (!btn) return;
    var text = btn.getAttribute('data-copy') || '';
    if (!text) return;
    var done = function () {
      var old = btn.textContent;
      btn.textContent = '복사됨!';
      setTimeout(function () { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(text, done); });
    } else fallback(text, done);
  });
  function fallback(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    done();
  }
  /* ── 계좌번호 복사 ── */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-copy-acc]');
    if (!btn) return;
    var text = btn.getAttribute('data-copy') || '';
    if (!text) return;
    var done = function () {
      btn.textContent = '복사됨!';
      btn.classList.add('is-copied');
      v2Toast('계좌번호를 복사했어요');
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { btn.textContent = '계좌번호 복사'; btn.classList.remove('is-copied'); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(text, done); });
    } else fallback(text, done);
  });

  /* ── 구성 박스 표시 · 계좌 렌더 ── */
  function v2Toast(msg) {
    var el = document.getElementById('v2gToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'v2gToast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('on'); }, 1800);
  }
  function applySections() {
    if (standalone) return;
    $$('[data-v2-sec]').forEach(function (el) {
      var key = el.getAttribute('data-v2-sec');
      if (key === 'account') return;   /* 계좌는 아래 applyAccounts 에서 */
      el.hidden = sections[key] === false;
    });
    applyAccounts();
  }
  function applyAccounts() {
    var on = sections.account !== false;
    $$('[data-v2-sec="account"]').forEach(function (sec) {
      sec.hidden = !on || (!accounts.length && shared);
    });
    $$('[data-v2-accounts]').forEach(function (box) {
      if (!accounts.length) { box.hidden = true; box.innerHTML = ''; return; }
      box.hidden = false;
      box.innerHTML = accounts.map(function (a, i) {
        return '<div class="v2-acc-item">' +
          (a.label ? '<p class="v2-acc-label">' + esc(a.label) + '</p>' : '') +
          '<p class="v2-acc-bank">' + esc(a.bank || '계좌') + '</p>' +
          (a.num ? '<p class="v2-acc-num">' + esc(a.num) + '</p>' : '') +
          (a.holder ? '<p class="v2-acc-holder">예금주 ' + esc(a.holder) + '</p>' : '') +
          (a.num ? '<button type="button" class="v2-acc-copy" data-copy-acc="' + i + '" data-copy="' + esc(a.num) + '">계좌번호 복사</button>' : '') +
          '</div>';
      }).join('');
    });
  }

  /* ── 초대장 하단 '답례품 인기 BEST' 배너 (쿠팡 파트너스 고지) ─
     공정위 추천·보증 등에 관한 표시·광고 심사지침에 따라 제휴 고지 문구를 배너 안에 함께 표시한다.
     누르면 부모(잔치모아 앱)에 알려 앱의 '답례품' 분야로 이동한다. */
  var GIFT_NOTE = '쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
  function mountGiftBanner() {
    if (document.querySelector('.v2-giftbn')) return;
    var foot = document.querySelector('footer.foot');
    if (!foot) return;
    var wrap = document.createElement('div');
    wrap.className = 'v2-giftbn';
    wrap.setAttribute('role', 'note');
    wrap.setAttribute('aria-label', '답례품 인기 BEST');
    wrap.innerHTML =
      '<button type="button" class="v2-giftbn-go" data-v2-gift="1">' +
        '<span class="v2-giftbn-em" aria-hidden="true">🎁</span>' +
        '<span class="v2-giftbn-tx"><b>답례품 인기 BEST</b><em>돌잔치 답례품 인기 상품 모아보기</em></span>' +
        '<span class="v2-giftbn-ar" aria-hidden="true">›</span>' +
      '</button>' +
      '<p class="v2-giftbn-note">' + GIFT_NOTE + '</p>';
    foot.appendChild(wrap);
  }
  document.addEventListener('click', function (e) {
    var g = e.target && e.target.closest && e.target.closest('[data-v2-gift]');
    if (!g) return;
    if (embedded) {
      try { window.parent.postMessage({ type: 'janchimoa:v2:gift' }, location.origin); } catch (err) {}
    } else {
      try { window.location.href = '../index.html'; } catch (err) {}
    }
  });

  /* ── 부모 창에서 오는 데이터 ── */
  function receive(m) {
    if (!m) return;
    if (typeof m.shared === 'boolean') shared = !!m.shared;
    if (m.sections && typeof m.sections === 'object') sections = normalizeSections(m.sections);
    if (Array.isArray(m.accounts)) accounts = cleanAccounts(m.accounts);
    if (m.text) applyText(m.text);
    if (typeof m.real === 'boolean') applyReal(m.real);
    if (m.links) applyLinks(m.links);
    applySections();
    if (Array.isArray(m.photos)) applyPhotos(m.photos);
    else renderGallery();
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var m = e.data || {};
    if (m.type === 'janchimoa:v2') receive(m);
  });

  function boot() {
    injectStyle();
    mountGiftBanner();
    if (seed) receive(seed);
    else if (embedded) applySections();
    if (!embedded) renderGallery();   /* 임베드(미리보기)는 부모 메시지를 받은 뒤 그린다 */
    try {
      if (embedded) {
        window.parent.postMessage({ type: 'janchimoa:v2:ready' }, location.origin);
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 검수용 상태 훅 */
  window.__V2 = {
    get real() { return real; },
    get shared() { return shared; },
    get hasSeed() { return !!seed; },
    get gallery() { return gallery.slice(); },
    get galleryPlaceholders() { return galleryPh; },
    get sections() { return normalizeSections(sections); },
    get accounts() { return accounts.slice(); },
    apply: receive,
    photos: applyPhotos,
    lbOpen: lbOpen,
    lbClose: lbClose,
    lbStep: lbStep
  };
})();
