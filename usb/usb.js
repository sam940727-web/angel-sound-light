(function () {
  var KEY = 'usb-song-locations-v2';
  var songs = window.USB_SONGS.slice().sort(function (a, b) {
    return a.orig === b.orig ? a.origNo - b.origNo : (a.orig < b.orig ? -1 : 1);
  });
  var loc = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
  songs.forEach(function (s) { if (!loc[s.id]) loc[s.id] = s.usb; });
  var app = document.getElementById('app');
  var view = null;      // null = home, else 'USB1' | 'USB2'
  var filter = 'all';   // all | old | new
  var selected = {};

  function save() { localStorage.setItem(KEY, JSON.stringify(loc)); }
  function esc(t) { return t.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function inUsb(u) { return songs.filter(function (s) { return loc[s.id] === u; }); }

  function home() {
    app.innerHTML = '<div class="cards">' + ['USB1', 'USB2'].map(function (u) {
      var l = inUsb(u);
      var o = l.filter(function (s) { return s.type === 'old'; }).length;
      return '<div class="card" data-usb="' + u + '"><h2>' + u + '</h2><p>共 ' + l.length + ' 首（老歌 ' + o + ' / 新歌 ' + (l.length - o) + '）</p></div>';
    }).join('') + '</div>';
    app.querySelectorAll('.card').forEach(function (c) {
      c.onclick = function () { view = c.dataset.usb; selected = {}; filter = 'all'; render(); };
    });
  }

  function detail() {
    var other = view === 'USB1' ? 'USB2' : 'USB1';
    var list = inUsb(view).filter(function (s) { return filter === 'all' || s.type === filter; });
    var tabs = [['all', '全部'], ['old', '老歌'], ['new', '新歌']].map(function (t) {
      return '<button data-f="' + t[0] + '" class="' + (filter === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
    }).join('');
    app.innerHTML =
      '<div class="bar"><button id="back" class="ghost" style="color:#222;border-color:#999">← 返回</button><h2 style="margin:0">' + view + '</h2><span class="spacer"></span><span class="tabs">' + tabs + '</span></div>' +
      '<div class="bar"><label><input type="checkbox" id="all"> 全选当前列表</label></div>' +
      (list.length ? '<ul>' + list.map(function (s, i) {
        return '<li><label><input type="checkbox" data-id="' + s.id + '"' + (selected[s.id] ? ' checked' : '') + '>' +
          '<b style="min-width:2.5em">' + String(i + 1).padStart(3, '0') + '</b>' + esc(s.name) +
          '<small style="color:#999">（原 ' + s.orig + ' #' + String(s.origNo).padStart(3, '0') + '）</small>' +
          '<span class="tag ' + s.type + '">' + (s.type === 'old' ? '老歌' : '新歌') + '</span></label></li>';
      }).join('') + '</ul>' : '<div class="empty">没有歌曲</div>') +
      '<div class="actions"><span id="count"></span><button id="move"></button></div>';

    function update() {
      var n = Object.keys(selected).length;
      document.getElementById('count').textContent = '已选 ' + n + ' 首';
      var b = document.getElementById('move');
      b.textContent = '转移到 ' + other;
      b.disabled = !n;
    }
    app.querySelectorAll('li input').forEach(function (i) {
      i.onchange = function () { if (i.checked) selected[i.dataset.id] = 1; else delete selected[i.dataset.id]; update(); };
    });
    document.getElementById('all').onchange = function (e) {
      app.querySelectorAll('li input').forEach(function (i) {
        i.checked = e.target.checked;
        if (i.checked) selected[i.dataset.id] = 1; else delete selected[i.dataset.id];
      });
      update();
    };
    app.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filter = b.dataset.f; render(); }; });
    document.getElementById('back').onclick = function () { view = null; render(); };
    document.getElementById('move').onclick = function () {
      Object.keys(selected).forEach(function (id) { loc[id] = other; });
      selected = {}; save(); render();
    };
    update();
  }

  function render() { view ? detail() : home(); }

  document.getElementById('reset').onclick = function () {
    if (!confirm('还原为建议分配（USB1 老歌 / USB2 新歌）？')) return;
    loc = {}; songs.forEach(function (s) { loc[s.id] = s.usb; });
    selected = {}; save(); render();
  };
  render();
})();
