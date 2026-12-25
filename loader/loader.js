// ST-Eldran-Patch 热更新 Loader（艾尔德兰角色卡补丁 · 单个酒馆助手脚本）
// 导入方式：酒馆助手 → 脚本 → 新建脚本，把整段代码粘贴进去保存并启用。
// 更新方式：打开「艾尔德兰补丁」面板点「检查更新」，或刷新页面时自动比对版本。
(function () {
  'use strict';

  var host = (window.parent && window.parent !== window && window.parent.document) ? window.parent : window;
  var OWNER = 'cone97218-alt';
  var REPO = 'ST-Eldran-Patch';
  var BRANCH = 'main';
  var VERSION_PATH = 'dist/version.json';
  var BUNDLE_PATH = 'dist/st-eldran-patch.js';
  var MIRRORS = [
    'https://raw.githubusercontent.com/' + OWNER + '/' + REPO + '/' + BRANCH + '/',
    'https://testingcf.jsdelivr.net/gh/' + OWNER + '/' + REPO + '@' + BRANCH + '/',
    'https://gcore.jsdelivr.net/gh/' + OWNER + '/' + REPO + '@' + BRANCH + '/',
    'https://fastly.jsdelivr.net/gh/' + OWNER + '/' + REPO + '@' + BRANCH + '/',
  ];
  var KEY_CODE = 'st-eldran-patch:loader:code';
  var KEY_HASH = 'st-eldran-patch:loader:hash';

  function getItem(k) {
    try { return host.localStorage.getItem(k); } catch (e) { return null; }
  }
  function setItem(k, v) {
    try { host.localStorage.setItem(k, v); } catch (e) {}
  }
  function notify(type, msg) {
    try {
      var bag = host.toastr;
      if (bag && typeof bag[type] === 'function') bag[type](String(msg), '艾尔德兰补丁');
    } catch (e) {}
  }
  function fetchText(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = host.setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('timeout'));
      }, ms || 12000);
      host.fetch(url, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (t) {
          if (done) return;
          done = true;
          host.clearTimeout(timer);
          resolve(t);
        }, function (e) {
          if (done) return;
          done = true;
          host.clearTimeout(timer);
          reject(e);
        });
    });
  }
  function runCode(code) {
    try {
      (new Function(code))();
      return true;
    } catch (e) {
      console.error('[ST-Eldran-Patch loader] run failed:', e);
      return false;
    }
  }

  var inFlight = null;
  function load(force) {
    if (inFlight) return inFlight;
    inFlight = (async function () {
      var cachedHash = getItem(KEY_HASH) || '';
      var bust = '?t=' + Date.now();
      var lastErr = null;
      // 并行询问所有镜像的 version.json，取 builtAt 最新的那个（避免某个 CDN 缓存滞后）
      var probes = MIRRORS.map(function (m) {
        return fetchText(m + VERSION_PATH + bust, 8000).then(function (raw) {
          var v = JSON.parse(raw);
          if (!v || !v.buildHash) throw new Error('bad version');
          return { ver: v, base: m };
        }).catch(function (e) { lastErr = e; return null; });
      });
      var found = (await Promise.all(probes)).filter(function (x) { return !!x; });
      var ver = null;
      var base = '';
      found.forEach(function (x) {
        var ta = Date.parse(x.ver.builtAt || 0) || 0;
        var tb = ver ? (Date.parse(ver.builtAt || 0) || 0) : -1;
        if (!ver || ta > tb) { ver = x.ver; base = x.base; }
      });
      if (!ver) throw (lastErr || new Error('版本信息读取失败'));
      var remoteHash = String(ver.buildHash || '');
      if (!force && remoteHash && remoteHash === cachedHash) {
        return { changed: false, version: ver.version, buildHash: remoteHash };
      }
      var bases = [base].concat(MIRRORS.filter(function (m) { return m !== base; }));
      var code = '';
      for (var j = 0; j < bases.length; j++) {
        try {
          var c = await fetchText(bases[j] + BUNDLE_PATH + bust, 15000);
          if (c && c.length > 500) {
            code = c;
            break;
          }
        } catch (e) {
          lastErr = e;
        }
      }
      if (!code) throw (lastErr || new Error('脚本下载失败'));
      if (!runCode(code)) throw new Error('脚本执行失败');
      setItem(KEY_CODE, code);
      setItem(KEY_HASH, remoteHash);
      return { changed: remoteHash !== cachedHash, version: ver.version, buildHash: remoteHash };
    })();
    return inFlight.finally(function () { inFlight = null; });
  }

  var api = {
    check: function () { return load(false); },
    forceUpdate: function (force) {
      return load(force !== false).then(function (r) { return !!r.changed; });
    },
    info: function () {
      return { repo: OWNER + '/' + REPO, hash: getItem(KEY_HASH) || '' };
    },
  };
  try { host.__ST_ELDRAN_PATCH_LOADER__ = api; } catch (e) {}
  try { window.__ST_ELDRAN_PATCH_LOADER__ = api; } catch (e) {}

  (async function () {
    var cached = getItem(KEY_CODE);
    var ran = false;
    if (cached && cached.length > 500) ran = runCode(cached);
    try {
      var r = await load(!ran);
      if (ran && r && r.changed) {
        notify('success', '已更新到 v' + (r.version || '') + ' (' + String(r.buildHash || '').slice(0, 7) + ')');
      }
    } catch (e) {
      console.warn('[ST-Eldran-Patch loader]', e);
      if (!ran) notify('error', '加载失败：' + ((e && e.message) || e));
    }
  })();
})();
