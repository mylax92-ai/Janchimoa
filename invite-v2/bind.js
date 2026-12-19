/* 잔치모아 v2 초대장 — 템플릿 ↔ 앱 데이터 연결
   - 앱(부모 창)이 iframe 주소 해시(#d=...)로 글자 데이터를, postMessage로 사진을 넘긴다.
   - 해시·메시지가 없으면 템플릿에 들어 있는 샘플 그대로 보여 준다.
   - 개인정보는 이 파일을 거치지 않고 DOM에만 반영된다(저장·전송 없음). */
(function () {
  'use strict';
  var seed = window.__INV_SEED || null;
  var real = false;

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
    document.querySelectorAll('img[data-bind-alt]').forEach(function () {});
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
    if (!list || !list.length) return;
    $$('[data-photo]').forEach(function (el) {
      var i = parseInt(el.getAttribute('data-photo'), 10) || 0;
      var src = list[i] || list[0];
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

  /* ── 부모 창에서 오는 데이터 ── */
  function receive(m) {
    if (!m) return;
    if (m.text) applyText(m.text);
    if (typeof m.real === 'boolean') applyReal(m.real);
    if (m.links) applyLinks(m.links);
    if (m.photos) applyPhotos(m.photos);
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var m = e.data || {};
    if (m.type === 'janchimoa:v2') receive(m);
  });

  function boot() {
    if (seed) receive(seed);
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'janchimoa:v2:ready' }, location.origin);
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 검수용 상태 훅 */
  window.__V2 = {
    get real() { return real; },
    get hasSeed() { return !!seed; },
    apply: receive,
    photos: applyPhotos
  };
})();
